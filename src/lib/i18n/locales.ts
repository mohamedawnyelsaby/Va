// src/lib/i18n/locales.ts
// The locales the app actually translates. Everything that routes, links or
// lists locales reads this list, so a language cannot be advertised in one
// place and missing in another. fr/es/de/zh/ja/ru render English today, so they
// are not listed here; add one only together with its page translations.

export const SUPPORTED_LOCALES = ['en', 'ar'] as const;
export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];
export const DEFAULT_LOCALE: SupportedLocale = 'en';
