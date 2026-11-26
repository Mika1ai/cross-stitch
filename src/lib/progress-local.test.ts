import { beforeEach, describe, expect, it } from 'vitest'
import { defaultProgressSettings } from './progress-settings'
import {
  diffProgress,
  hasAnyDirtyProgress,
  listDirtyProgress,
  progressContentOf,
  progressFingerprint,
  progressLocalKey,
  readLocalProgress,
  writeLocalProgress,
  type LocalProgressSnapshot,
  type ProgressContent,
} from './progress-local'

function content(partial?: Partial<ProgressContent>): ProgressContent {
  return {
    done: partial?.done ?? [1, 2],
    settings: partial?.settings ?? defaultProgressSettings(),
    lastDoneIndex: partial?.lastDoneIndex ?? 2,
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
    lastSyncedAt: partial?.lastSyncedAt ?? null,
    lastSynced: partial?.lastSynced ?? null,
  }
}

describe('progressLocalKey', () => {
  it('scopes by user and scheme', () => {
    expect(progressLocalKey('u1', 's1')).toBe('cross-stitch.progress.u1.s1')
    expect(progressLocalKey('u1', 's1')).not.toBe(progressLocalKey('u2', 's1'))
  })
})

describe('progressFingerprint / diffProgress', () => {
  it('ignores done order in fingerprint', () => {
    const a = content({ done: [3, 1, 2] })
    const b = content({ done: [1, 2, 3] })
    expect(progressFingerprint(a)).toBe(progressFingerprint(b))
  })

  it('detects done and settings diffs', () => {
    const local = content({ done: [1], lastDoneIndex: 1 })
    const remote = content({
      done: [1, 2],
      lastDoneIndex: 2,
      settings: { ...defaultProgressSettings(), showCompass: true },
    })
    expect(diffProgress(local, remote)).toEqual({
      localDoneCount: 1,
      remoteDoneCount: 2,
      doneDiffers: true,
      settingsDiffer: true,
    })
  })

  it('reports equal when only done order differs', () => {
    const local = content({ done: [2, 1] })
    const remote = content({ done: [1, 2] })
    expect(diffProgress(local, remote)).toMatchObject({
      doneDiffers: false,
      settingsDiffer: false,
    })
  })
})

describe('localStorage progress draft', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('round-trips write/read and dirty flag', () => {
    const draft = snapshot({ dirty: true, done: [9], lastDoneIndex: 9 })
    writeLocalProgress('user-a', 'scheme-a', draft)
    expect(readLocalProgress('user-a', 'scheme-a')).toEqual(draft)
    expect(readLocalProgress('user-b', 'scheme-a')).toBeNull()
  })

  it('lists only dirty drafts for the user', () => {
    writeLocalProgress(
      'user-a',
      's1',
      snapshot({ dirty: true, done: [1], lastDoneIndex: 1 }),
    )
    writeLocalProgress(
      'user-a',
      's2',
      snapshot({ dirty: false, done: [2], lastDoneIndex: 2 }),
    )
    writeLocalProgress(
      'user-b',
      's1',
      snapshot({ dirty: true, done: [3], lastDoneIndex: 3 }),
    )

    const dirty = listDirtyProgress('user-a')
    expect(dirty.map((d) => d.schemeId).sort()).toEqual(['s1'])
    expect(hasAnyDirtyProgress('user-a')).toBe(true)
    expect(hasAnyDirtyProgress('user-b')).toBe(true)

    writeLocalProgress(
      'user-a',
      's1',
      snapshot({ dirty: false, done: [1], lastDoneIndex: 1 }),
    )
    expect(hasAnyDirtyProgress('user-a')).toBe(false)
  })

  it('returns null on corrupt JSON', () => {
    localStorage.setItem(progressLocalKey('u', 's'), '{not-json')
    expect(readLocalProgress('u', 's')).toBeNull()
  })

  it('progressContentOf strips sync metadata', () => {
    const full = snapshot({ dirty: true, lastSyncedAt: 'x' })
    expect(progressContentOf(full)).toEqual({
      done: full.done,
      settings: full.settings,
      lastDoneIndex: full.lastDoneIndex,
    })
  })
})
