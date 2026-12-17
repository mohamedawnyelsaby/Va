// src/lib/i18n/locales.ts
// The locales the app actually translates. Everything that routes, links or
// lists locales reads this list, so a language cannot be advertised in one
// place and missing in another. fr/es/de/zh/ja/ru render English today, so they
// are not listed here; add one only together with its page translations.
//
// This file is also the single source of truth for everything a locale decides
// beyond its translations: the `lang`/`dir` the <html> element must carry, the
// script direction, and the BCP-47 tag handed to Intl. src/app/[locale]/layout.tsx
// (the document shell) and src/components/providers/index.tsx (the client
// providers) both read it, so a page cannot end up with one locale's text and
// another locale's direction.

export const SUPPORTED_LOCALES = ['en', 'ar'] as const;
export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];
export const DEFAULT_LOCALE: SupportedLocale = 'en';

/** Locales written right to left. Keep in sync with SUPPORTED_LOCALES. */
export const RTL_LOCALES = ['ar'] as const;

export function isSupportedLocale(value: string): value is SupportedLocale {
  return (SUPPORTED_LOCALES as readonly string[]).includes(value);
}

/**
 * Turns whatever a URL, a cookie or an `Accept-Language` header produced into a
 * locale the app can render: `ar-EG` and `ar_eg` become `ar`, and anything
 * unknown becomes the default instead of throwing.
 */
export function normalizeLocale(value: string | null | undefined): SupportedLocale {
  if (!value) {return DEFAULT_LOCALE;}
  const base = value.toLowerCase().split(/[-_]/)[0];
  return isSupportedLocale(base) ? base : DEFAULT_LOCALE;
}

/** The reading direction of a locale: 'rtl' for Arabic, 'ltr' otherwise. */
export function localeDirection(locale: string | null | undefined): 'rtl' | 'ltr' {
  return (RTL_LOCALES as readonly string[]).includes(normalizeLocale(locale)) ? 'rtl' : 'ltr';
}

export interface HtmlLangAttributes {
  lang: SupportedLocale;
  dir: 'rtl' | 'ltr';
  'data-locale': SupportedLocale;
}

/**
 * The attributes the <html> element must carry for a locale.
 *
 * They belong on <html> and not on a wrapper <div>: that is what makes a screen
 * reader pick the Arabic voice, what stops the browser from offering to
 * translate an already-Arabic page, and what gives every element on the page —
 * including toasts and modals mounted outside the page body — the right
 * direction and font.
 */
export function htmlLangAttributes(locale: string | null | undefined): HtmlLangAttributes {
  const supported = normalizeLocale(locale);
  return {
    lang: supported,
    dir: localeDirection(supported),
    'data-locale': supported,
  };
}

/**
 * The BCP-47 tag to hand to Intl for a locale.
 *
 * Arabic pages read Arabic month and day names, but keep Western digits
 * (`-u-nu-latn`): the Arabic copy in translations.ts already writes prices and
 * counts that way, and mixing ٤٢٠ with $420 in one screen reads as two
 * different products. English pins `en-US` so a server in one region and a
 * browser in another produce the same string instead of a hydration mismatch.
 */
export function intlLocale(locale: string | null | undefined): string {
  const supported = normalizeLocale(locale);
  return supported === 'ar' ? 'ar-EG-u-nu-latn' : 'en-US';
}
