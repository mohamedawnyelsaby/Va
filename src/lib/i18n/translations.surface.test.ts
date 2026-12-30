// @vitest-environment node
//
// FE-25: only the routed locales are bundled.
//
// fr, es, de, zh, ja and ru had entries in the translations map and no route -
// middleware.ts retires every one of them to /en - and each of their objects was
// the English block with a handful of strings translated. Bundling them shipped
// six unused copies of the whole app's copy to every visitor.
import { describe, it, expect } from 'vitest';
import { t, translations } from '@/lib/i18n/translations';
import { SUPPORTED_LOCALES } from '@/lib/i18n/locales';

describe('the translation map', () => {
  it('bundles exactly the routed locales', () => {
    expect(Object.keys(translations).sort()).toEqual([...SUPPORTED_LOCALES].sort());
    expect(Object.keys(translations).sort()).toEqual(['ar', 'en']);
  });

  it('still answers for an unknown locale, in English', () => {
    // The reader falls back rather than returning undefined; a stale bookmark to
    // /fr/... must not render an empty page.
    expect(t('fr').nav.hotels).toBe(translations.en.nav.hotels);
  });
});
