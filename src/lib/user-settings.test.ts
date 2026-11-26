import { describe, expect, it, vi } from 'vitest'

vi.mock('./supabase', () => ({
  supabase: {},
  schemePreviewUrl: () => '',
}))

import {
  USER_SETTINGS_DEFAULTS,
  mergeUserSettingsPrefs,
} from './user-settings'

describe('mergeUserSettingsPrefs', () => {
  it('returns defaults for invalid input', () => {
    expect(mergeUserSettingsPrefs(null)).toEqual(USER_SETTINGS_DEFAULTS)
    expect(mergeUserSettingsPrefs('x')).toEqual(USER_SETTINGS_DEFAULTS)
  })

  it('keeps valid prefs and rejects bad locale', () => {
    expect(
      mergeUserSettingsPrefs({
        locale: 'en',
        darkTheme: false,
        markDoneOnSingleTap: true,
      }),
    ).toEqual({
      locale: 'en',
      darkTheme: false,
      markDoneOnSingleTap: true,
    })
    expect(
      mergeUserSettingsPrefs({
        locale: 'de',
        darkTheme: 'yes',
        markDoneOnSingleTap: 1,
      }),
    ).toEqual(USER_SETTINGS_DEFAULTS)
  })
})
