import { describe, expect, it } from 'vitest'
import {
  defaultProgressSettings,
  mergeProgressSettings,
} from './progress-settings'

describe('mergeProgressSettings', () => {
  it('returns defaults for null/invalid', () => {
    expect(mergeProgressSettings(null)).toEqual(defaultProgressSettings())
    expect(mergeProgressSettings('x')).toEqual(defaultProgressSettings())
  })

  it('keeps valid activeCode / showProgress and filters hiddenCodes', () => {
    const merged = mergeProgressSettings({
      activeCode: '310',
      showProgress: true,
      hiddenCodes: ['a', 1, null, 'b'] as unknown as string[],
      showCompass: true,
    })
    expect(merged.activeCode).toBe('310')
    expect(merged.showProgress).toBe(true)
    expect(merged.hiddenCodes).toEqual(['a', 'b'])
    expect(merged.showCompass).toBe(true)
  })

  it('rejects bad activeCode and compass points', () => {
    const merged = mergeProgressSettings({
      activeCode: 42 as unknown as string,
      compassFrom: { x: 1 },
      compassTo: { x: 2, y: Number.NaN },
    })
    expect(merged.activeCode).toBeNull()
    expect(merged.compassFrom).toBeNull()
    expect(merged.compassTo).toBeNull()
  })

  it('accepts finite compass cells', () => {
    const merged = mergeProgressSettings({
      compassFrom: { x: 3, y: 4 },
      compassTo: { x: 5, y: 6 },
    })
    expect(merged.compassFrom).toEqual({ x: 3, y: 4 })
    expect(merged.compassTo).toEqual({ x: 5, y: 6 })
  })
})
