import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defaultProgressSettings } from '../lib/progress-settings'
import {
  progressFingerprint,
  readLocalProgress,
  writeLocalProgress,
  type LocalProgressSnapshot,
  type ProgressContent,
} from '../lib/progress-local'
import type { SchemeRow, UserProgressRow } from '../types/database'

const fetchScheme = vi.fn()
const ensureUserProgress = vi.fn()
const saveUserProgress = vi.fn()

vi.mock('../lib/schemes-api', () => ({
  fetchScheme: (...args: unknown[]) => fetchScheme(...args),
  ensureUserProgress: (...args: unknown[]) => ensureUserProgress(...args),
  saveUserProgress: (...args: unknown[]) => saveUserProgress(...args),
}))

import { useSchemeStore } from './scheme'

const userId = 'user-1'
const schemeId = 'scheme-1'

function schemeRow(): SchemeRow {
  return {
    id: schemeId,
    slug: 'demo',
    title: 'Demo',
    preview_path: null,
    width: 2,
    height: 2,
    palette: [
      { color: '#ff0000ff', code: '310', symbol: 'A', icon: null },
      { color: '#00ff00ff', code: '311', symbol: 'B', icon: null },
    ],
    cells: [0, 1, 0, 1],
    created_at: '2026-01-01T00:00:00.000Z',
  }
}

function progressRow(partial?: Partial<UserProgressRow>): UserProgressRow {
  return {
    id: 'progress-1',
    user_id: userId,
    scheme_id: schemeId,
    done: [],
    settings: defaultProgressSettings(),
    last_done_index: null,
    updated_at: '2026-01-01T00:00:00.000Z',
    ...partial,
  }
}

function content(partial?: Partial<ProgressContent>): ProgressContent {
  return {
    done: partial?.done ?? [],
    settings: partial?.settings ?? defaultProgressSettings(),
    lastDoneIndex: partial?.lastDoneIndex ?? null,
  }
}

function snapshot(
  partial?: Partial<LocalProgressSnapshot>,
): LocalProgressSnapshot {
  const base = content(partial)
  return {
    ...base,
    updatedAt: partial?.updatedAt ?? '2026-01-01T00:00:00.000Z',
    dirty: partial?.dirty ?? false,
    lastSyncedAt: partial?.lastSyncedAt ?? '2026-01-01T00:00:00.000Z',
    lastSynced: partial?.lastSynced ?? base,
  }
}

describe('scheme store sync', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
    fetchScheme.mockReset()
    ensureUserProgress.mockReset()
    saveUserProgress.mockReset()
    fetchScheme.mockResolvedValue(schemeRow())
    ensureUserProgress.mockResolvedValue(progressRow())
    saveUserProgress.mockResolvedValue(undefined)
  })

  it('hydrates from server when local draft is absent', async () => {
    const store = useSchemeStore()
    await store.loadScheme(schemeId, userId)
    expect(store.pendingConflict).toBeNull()
    expect(store.dirty).toBe(false)
    expect(store.done.size).toBe(0)
    expect(readLocalProgress(userId, schemeId)?.dirty).toBe(false)
  })

  it('opens conflict when local fingerprint differs from server', async () => {
    writeLocalProgress(
      userId,
      schemeId,
      snapshot({
        done: [0, 1],
        lastDoneIndex: 1,
        dirty: true,
        lastSynced: content({ done: [] }),
      }),
    )
    ensureUserProgress.mockResolvedValue(
      progressRow({ done: [], last_done_index: null }),
    )

    const store = useSchemeStore()
    await store.loadScheme(schemeId, userId)

    expect(store.pendingConflict).not.toBeNull()
    expect(store.pendingConflict?.doneDiffers).toBe(true)
    expect([...store.done].sort()).toEqual([0, 1])
    expect(store.dirty).toBe(true)
  })

  it('resolveConflict(local) keeps draft and force-saves', async () => {
    writeLocalProgress(
      userId,
      schemeId,
      snapshot({
        done: [2],
        lastDoneIndex: 2,
        dirty: true,
        lastSynced: content(),
      }),
    )
    const store = useSchemeStore()
    await store.loadScheme(schemeId, userId)
    expect(store.pendingConflict).not.toBeNull()

    await store.resolveConflict('local')

    expect(store.pendingConflict).toBeNull()
    expect([...store.done]).toEqual([2])
    expect(saveUserProgress).toHaveBeenCalled()
    expect(store.dirty).toBe(false)
    expect(
      progressFingerprint(readLocalProgress(userId, schemeId)!),
    ).toBe(progressFingerprint(content({ done: [2], lastDoneIndex: 2 })))
  })

  it('resolveConflict(server) restores server snapshot without save', async () => {
    writeLocalProgress(
      userId,
      schemeId,
      snapshot({
        done: [2],
        lastDoneIndex: 2,
        dirty: true,
        lastSynced: content(),
      }),
    )
    ensureUserProgress.mockResolvedValue(
      progressRow({ done: [0], last_done_index: 0 }),
    )
    const store = useSchemeStore()
    await store.loadScheme(schemeId, userId)

    await store.resolveConflict('server')

    expect(store.pendingConflict).toBeNull()
    expect([...store.done]).toEqual([0])
    expect(store.dirty).toBe(false)
    expect(saveUserProgress).not.toHaveBeenCalled()
  })

  it('discardLocalDraft restores synced baseline', async () => {
    ensureUserProgress.mockResolvedValue(
      progressRow({ done: [0], last_done_index: 0 }),
    )
    const store = useSchemeStore()
    await store.loadScheme(schemeId, userId)
    store.toggleCell(1)
    expect(store.dirty).toBe(true)
    expect(store.done.has(1)).toBe(true)

    expect(store.discardLocalDraft()).toBe(true)
    expect(store.dirty).toBe(false)
    expect([...store.done]).toEqual([0])
    expect(readLocalProgress(userId, schemeId)?.dirty).toBe(false)
  })

  it('flushAllDirtyForUser pushes other dirty schemes', async () => {
    const otherScheme = 'scheme-2'
    writeLocalProgress(
      userId,
      otherScheme,
      snapshot({
        done: [3],
        lastDoneIndex: 3,
        dirty: true,
        lastSynced: content(),
      }),
    )
    ensureUserProgress
      .mockResolvedValueOnce(progressRow())
      .mockResolvedValueOnce(
        progressRow({ id: 'progress-2', scheme_id: otherScheme }),
      )

    const store = useSchemeStore()
    await store.loadScheme(schemeId, userId)
    store.toggleCell(0)
    expect(store.dirty).toBe(true)

    const ok = await store.flushAllDirtyForUser(userId)
    expect(ok).toBe(true)
    expect(store.dirty).toBe(false)
    expect(saveUserProgress).toHaveBeenCalledTimes(2)
    expect(readLocalProgress(userId, otherScheme)?.dirty).toBe(false)
  })

  it('discardAllDirtyForUser clears other dirty drafts', async () => {
    const otherScheme = 'scheme-2'
    const baseline = content({ done: [1], lastDoneIndex: 1 })
    writeLocalProgress(
      userId,
      otherScheme,
      snapshot({
        done: [1, 2],
        lastDoneIndex: 2,
        dirty: true,
        lastSynced: baseline,
      }),
    )
    const store = useSchemeStore()
    await store.loadScheme(schemeId, userId)

    store.discardAllDirtyForUser(userId)

    const other = readLocalProgress(userId, otherScheme)!
    expect(other.dirty).toBe(false)
    expect(other.done).toEqual([1])
    expect(saveUserProgress).not.toHaveBeenCalled()
  })
})
