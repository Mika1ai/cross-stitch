import { describe, expect, it } from 'vitest'
import type { ProgressDiff } from './progress-local'
import { formatSyncDiffMessage } from './sync-diff-message'

const t = (key: string, values?: Record<string, unknown>) =>
  values ? `${key}:${JSON.stringify(values)}` : key

function diff(partial: Partial<ProgressDiff>): ProgressDiff {
  return {
    localDoneCount: 0,
    remoteDoneCount: 0,
    doneDiffers: false,
    settingsDiffer: false,
    ...partial,
  }
}

describe('formatSyncDiffMessage', () => {
  it('asks only when there are no diffs', () => {
    expect(formatSyncDiffMessage(t, [], 'sync.askLeave')).toBe('sync.askLeave')
  })

  it('describes a single diff then asks', () => {
    const message = formatSyncDiffMessage(
      t,
      [diff({ doneDiffers: true, localDoneCount: 3, remoteDoneCount: 1 })],
      'sync.askLeave',
    )
    expect(message).toContain('sync.diffStitches:{"local":3,"server":1}')
    expect(message.endsWith('sync.askLeave')).toBe(true)
  })

  it('summarizes several diffs with bullets', () => {
    const message = formatSyncDiffMessage(
      t,
      [
        diff({ doneDiffers: true, localDoneCount: 2, remoteDoneCount: 5 }),
        diff({ settingsDiffer: true }),
      ],
      'sync.askSignOut',
    )
    expect(message).toContain('sync.diffSeveral:{"count":2}')
    expect(message).toContain('• ')
    expect(message).toContain('sync.diffSettingsInline')
    expect(message.endsWith('sync.askSignOut')).toBe(true)
  })
})
