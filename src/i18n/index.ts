import { createI18n } from 'vue-i18n'
import en from './locales/en.json'
import ru from './locales/ru.json'

/** Supported UI locales (display labels come from i18n). */
export const SUPPORTED_LOCALES = [{ code: 'ru' }, { code: 'en' }] as const

export type AppLocale = (typeof SUPPORTED_LOCALES)[number]['code']

export const DEFAULT_LOCALE: AppLocale = 'ru'

export const i18n = createI18n({
  legacy: false,
  locale: DEFAULT_LOCALE,
  fallbackLocale: 'en',
  messages: {
    ru,
    en,
  },
})

export function isAppLocale(value: string): value is AppLocale {
  return SUPPORTED_LOCALES.some((item) => item.code === value)
}
