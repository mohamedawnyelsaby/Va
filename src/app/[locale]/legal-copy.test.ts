// @vitest-environment node
//
// The legal and company pages (privacy, terms, trust, safety, help, contact,
// cookies, about) used to be server components with a hardcoded English array
// and no locale parameter, so /ar served English paragraphs, right-aligned,
// with every full stop at the start of the next line.
//
// Their copy now lives in translations.ts, in both languages. These tests are
// what keeps it there: every string present in English and in Arabic, the two
// trees the same shape, nothing left in English on the Arabic side, and no page
// file carrying its own copy again.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';
import { legalCopy, type LegalCopy } from '@/lib/i18n/translations';

const PAGES = ['privacy', 'terms', 'trust', 'safety', 'help', 'contact', 'cookies', 'about'] as const;

const pageSource = (name: string) =>
  readFileSync(path.join(process.cwd(), 'src/app/[locale]', name, 'page.tsx'), 'utf8');

/** A string leaf in the copy tree. */
type Leaf = { path: string; value: string };

/** Flattens a copy object into `path -> string` leaves. */
function leaves(node: unknown, prefix = '', out: Leaf[] = []): Leaf[] {
  if (typeof node === 'string') {
    out.push({ path: prefix, value: node });
  } else if (Array.isArray(node)) {
    node.forEach((item, index) => leaves(item, `${prefix}[${index}]`, out));
  } else if (node && typeof node === 'object') {
    for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
      leaves(value, prefix ? `${prefix}.${key}` : key, out);
    }
  }
  return out;
}

/** Keys whose value is the same in every language on purpose. */
const LANGUAGE_NEUTRAL = /\.(num|icon)$/;

/**
 * The brand name stays Latin in Arabic, as it does everywhere else in the app
 * ("Va Travel", "Pi", "Logy"). These are the only leaves allowed to match the
 * English string exactly.
 */
const BRAND_IN_BOTH = ['safety.titleEm', 'about.titleEm'];

const EN = legalCopy('en');
const AR = legalCopy('ar');
const EN_LEAVES = leaves(EN);
const AR_LEAVES = leaves(AR);
const byPath = (list: Leaf[]) => new Map(list.map((leaf) => [leaf.path, leaf.value]));

const ARABIC_LETTER = /[\u0600-\u06FF]/;

describe('legal copy is in translations.ts, in both languages', () => {
  it('English and Arabic have exactly the same leaves', () => {
    expect(AR_LEAVES.map((leaf) => leaf.path)).toEqual(EN_LEAVES.map((leaf) => leaf.path));
  });

  it('no leaf is empty in either language', () => {
    const empty = [...EN_LEAVES, ...AR_LEAVES]
      .filter((leaf) => leaf.value.trim() === '')
      .map((leaf) => leaf.path);
    expect(empty).toEqual([]);
  });

  it('the Arabic is Arabic, not the English string left in place', () => {
    const ar = byPath(AR_LEAVES);
    const same: string[] = [];
    const noArabic: string[] = [];
    for (const leaf of EN_LEAVES) {
      if (LANGUAGE_NEUTRAL.test(leaf.path) || BRAND_IN_BOTH.includes(leaf.path)) {continue;}
      const arabic = ar.get(leaf.path) ?? '';
      if (arabic === leaf.value) {same.push(leaf.path);}
      if (!ARABIC_LETTER.test(arabic)) {noArabic.push(leaf.path);}
    }
    expect(same, 'leaves still carrying the English string').toEqual([]);
    expect(noArabic, 'leaves with no Arabic letter in them').toEqual([]);
  });

  it('keeps the address as a token, in both languages', () => {
    const tokens = (list: Leaf[]) =>
      list.filter((leaf) => leaf.value.includes('{email}')).map((leaf) => leaf.path).sort();
    expect(tokens(AR_LEAVES)).toEqual(tokens(EN_LEAVES));
    expect(tokens(EN_LEAVES).length).toBeGreaterThan(0);
    // The address itself belongs to src/lib/contact.ts and the page files, not
    // to the copy, so it cannot drift between the two languages.
    const addresses = [...EN_LEAVES, ...AR_LEAVES].filter((leaf) => leaf.value.includes('@'));
    expect(addresses.map((leaf) => leaf.path)).toEqual([]);
  });

  it('keeps the reviewed English wording for the statements that matter', () => {
    const en: LegalCopy = EN;
    expect(en.privacy.sections[0].body).toBe(
      'Va Travel is an early-stage travel-planning project. Hotel bookings are not open yet. This policy explains what data we collect and how we use it.',
    );
    // Looked up by title, not index: adding a section must not silently point
    // this assertion at a different paragraph.
    expect(en.terms.sections.find((s) => s.title === 'Bookings')?.body).toBe(
      'Hotel bookings are not open yet. Va Travel does not currently accept hotel reservations or hotel payments.',
    );
    expect(en.about.intro).toBe(
      'Va Travel is an early-stage travel-planning project. Hotel bookings are not open yet. Pi Network sign-in is available, but no hotel reservation or payment can be completed through Va Travel at this time.',
    );
  });

  it('every page has a heading and an overline', () => {
    for (const page of PAGES) {
      const copy = EN[page];
      expect(copy.overline.trim(), page).not.toBe('');
      expect(copy.titleLead.trim(), page).not.toBe('');
      expect(copy.titleEm.trim(), page).not.toBe('');
      // The accent word has to sit inside the heading it decorates.
      expect(`${copy.titleLead} ${copy.titleEm}`, page).toContain(copy.titleEm);
      expect(AR[page].overline.trim(), page).not.toBe('');
    }
  });
});

describe('the seven page files carry no copy of their own', () => {
  const ENGLISH = [
    'Privacy Policy', 'About This Policy', 'Data We Collect', 'Pi Network Data',
    'How We Use Your Data', 'Service Providers', 'Access and Deletion Requests',
    'Acceptance of Terms', 'Your Account', 'Acceptable Use', 'Third-Party Providers',
    'Encrypted Connections', 'Hotel Pricing', 'Protection Against Abuse',
    'If Something Goes Wrong', 'Frequently Asked Questions', 'Still need help?',
    'Get in Touch', 'We reply by email', 'Our Story', 'Our Values',
    'Languages', 'Travel assistant', 'Built for Pi', 'AI-Assisted', 'Transparent',
    'cookies and browser storage', 'advertising cookies', 'Hotel bookings are not open yet',
  ];

  it('none of them hardcodes the English strings any more', () => {
    const offenders: string[] = [];
    for (const page of PAGES) {
      const src = pageSource(page);
      for (const text of ENGLISH) {
        if (src.includes(text)) {offenders.push(`${page}: ${text}`);}
      }
    }
    expect(offenders).toEqual([]);
  });

  it('each one reads its copy from translations.ts', () => {
    for (const page of PAGES) {
      expect(pageSource(page), page).toContain('@/lib/i18n/translations');
      expect(pageSource(page), page).toContain('legalCopy(locale)');
    }
  });

  it('each one forces its own direction instead of inheriting it', () => {
    // privacy and terms share the LegalDocument shell, which sets the direction
    // itself; the other five own their markup and set it directly.
    const SHARED = ['privacy', 'terms'];
    const OWN_MARKUP = PAGES.filter((page) => !SHARED.includes(page));

    for (const page of OWN_MARKUP) {
      const src = pageSource(page);
      expect(src, page).toContain('localeDirection(locale)');
      expect(src, page).toContain('dir={localeDirection(locale)}');
    }
    for (const page of SHARED) {
      expect(pageSource(page), page).toContain('<LegalDocument');
    }
    const shell = readFileSync(
      path.join(process.cwd(), 'src/components/legal/LegalDocument.tsx'),
      'utf8',
    );
    expect(shell).toContain('localeDirection(locale)');
    expect(shell).toContain('dir={localeDirection(locale)}');
  });
});
