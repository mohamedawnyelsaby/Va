// @vitest-environment node
//
// Defect: every page shipped <html lang="en" dir="ltr">, and the Arabic was
// marked on an inner <div> instead. A screen reader reads an Arabic page in an
// English voice, the browser offers to translate it, and search engines file it
// as English.
//
// Two checks: the locale → attributes decision (behaviour), and the fact that
// the decision reaches the one <html> element in the tree (wiring).
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync, existsSync } from 'fs';
import path from 'path';
import {
  DEFAULT_LOCALE,
  htmlLangAttributes,
  intlLocale,
  localeDirection,
  normalizeLocale,
} from './locales';

const SRC = path.join(process.cwd(), 'src');

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) {walk(full, out);}
    else {out.push(full);}
  }
  return out;
}

const read = (rel: string) => readFileSync(path.join(SRC, rel), 'utf8');

/** Source with comments removed, so a comment mentioning <html> is not a match. */
function withoutComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
}

/**
 * Route files that could render the document. An email template in lib/ also
 * contains <html>; only a route file decides what the page's document is.
 */
const routeFiles = walk(path.join(SRC, 'app')).filter((f) =>
  /(layout|page|template|error|not-found)\.tsx$/.test(f) && !/\.test\.tsx$/.test(f)
);

describe('the <html> element carries the locale', () => {
  it('Arabic is lang="ar" dir="rtl", English is lang="en" dir="ltr"', () => {
    expect(htmlLangAttributes('ar')).toEqual({ lang: 'ar', dir: 'rtl', 'data-locale': 'ar' });
    expect(htmlLangAttributes('en')).toEqual({ lang: 'en', dir: 'ltr', 'data-locale': 'en' });
  });

  it('a regional or retired locale resolves to a supported one instead of throwing', () => {
    expect(htmlLangAttributes('ar-EG')).toEqual({ lang: 'ar', dir: 'rtl', 'data-locale': 'ar' });
    expect(htmlLangAttributes('ar_eg').lang).toBe('ar');
    // retired locales are redirected by middleware, but a stale link must not
    // produce lang="fr" on an English page
    expect(htmlLangAttributes('fr')).toEqual({
      lang: DEFAULT_LOCALE,
      dir: 'ltr',
      'data-locale': DEFAULT_LOCALE,
    });
    expect(htmlLangAttributes(undefined).lang).toBe(DEFAULT_LOCALE);
    expect(normalizeLocale(null)).toBe(DEFAULT_LOCALE);
  });

  it('direction and Intl tag follow the locale', () => {
    expect(localeDirection('ar')).toBe('rtl');
    expect(localeDirection('en')).toBe('ltr');
    expect(intlLocale('ar')).toMatch(/^ar(-|$)/);
    expect(intlLocale('en')).toBe('en-US');
  });

  it('exactly one route file renders <html>, and it is the [locale] layout', () => {
    const owners = routeFiles
      .filter((f) => /<html[\s>]/.test(withoutComments(readFileSync(f, 'utf8'))))
      .map((f) => path.relative(path.join(SRC, 'app'), f));

    expect(owners).toEqual([path.join('[locale]', 'layout.tsx')]);
    // the old shell is gone: a second <html> would nest inside this one
    expect(existsSync(path.join(SRC, 'app', 'layout.tsx'))).toBe(false);
  });

  it('the <html> tag takes lang/dir from the locale, not from literals', () => {
    const layout = withoutComments(read('app/[locale]/layout.tsx'));
    const htmlTag = layout.match(/<html\b[\s\S]*?>/)?.[0] ?? '';

    expect(htmlTag, '<html> element not found').not.toBe('');
    expect(htmlTag).toContain('{...'); // attributes come from the helper
    expect(htmlTag).not.toMatch(/lang="en"/);
    expect(htmlTag).not.toMatch(/dir="ltr"/);
    expect(layout).toContain('htmlLangAttributes(');
  });

  it('the layout hands the same locale to the client providers', () => {
    const layout = withoutComments(read('app/[locale]/layout.tsx'));
    expect(layout).toMatch(/<Providers\s+locale=\{locale\}/);
  });
});
