// @vitest-environment node
//
// Defect: Arabic text was synthetically bolded and letter-spaced, which breaks
// the joins between Arabic letters — the browser fakes a bold face by smearing
// each glyph, and any tracking pulls the joined letters apart.
//
// Cairo ships 300/400/500/600 only (src/app/[locale]/layout.tsx), so a rule that
// asks an Arabic element for 700 or 900 can only be faked. These checks read the
// stylesheets and fail on a weight Cairo does not have, on a positive
// letter-spacing applied to Arabic, and on missing font-synthesis protection.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';

const read = (rel: string) => readFileSync(path.join(process.cwd(), 'src', rel), 'utf8');
const globals = read('app/globals.css');
const vg = read('app/vg.css');
const responsive = read('app/responsive.css');

/** Weights that exist as real files (see the localFont() calls in the layout). */
const CAIRO_WEIGHTS = new Set(['300', '400', '500', '600']);
const KEYWORD_TO_WEIGHT: Record<string, string> = {
  normal: '400',
  bold: '700',
  bolder: '700',
  lighter: '300',
};

/** Every `selector{...}` rule in a stylesheet. */
function rules(css: string): { selector: string; declarations: string }[] {
  const out: { selector: string; declarations: string }[] = [];
  for (const m of css.matchAll(/([^{}@]+)\{([^{}]*)\}/g)) {
    out.push({ selector: m[1].trim(), declarations: m[2] });
  }
  return out;
}

/** Rules that target Arabic: :lang(ar), [lang="ar"], [data-locale="ar"] or [dir="rtl"]. */
const ARABIC_SELECTOR = /:lang\(ar\)|\[lang="ar"\]|\[data-locale="ar"\]|\[dir="rtl"\]/;

interface Declaration {
  selector: string;
  value: string;
}

/** Every declaration of `property` in `css` whose selector targets Arabic. */
function arabicDeclarations(css: string, property: string): Declaration[] {
  const found: Declaration[] = [];
  for (const { selector, declarations } of rules(css)) {
    if (!ARABIC_SELECTOR.test(selector)) {continue;}
    for (const m of declarations.matchAll(new RegExp(`${property}\\s*:\\s*([^;}]+)`, 'g'))) {
      found.push({ selector, value: m[1].replace(/!important/i, '').trim() });
    }
  }
  return found;
}

const isZeroTracking = (value: string) => /^(0|normal|inherit|initial|unset)$/.test(value);

describe('Arabic type rules', () => {
  it('no Arabic rule asks for a font weight Cairo does not ship', () => {
    const offenders = arabicDeclarations(globals, 'font-weight')
      .filter((d) => !CAIRO_WEIGHTS.has(KEYWORD_TO_WEIGHT[d.value] ?? d.value))
      .map((d) => `${d.selector} { font-weight: ${d.value} }`);

    expect(offenders, 'Arabic text asked for a weight the browser would have to fake').toEqual([]);
  });

  it('no Arabic rule letter-spaces its text', () => {
    const offenders = arabicDeclarations(globals, 'letter-spacing')
      .filter((d) => !isZeroTracking(d.value))
      .map((d) => `${d.selector} { letter-spacing: ${d.value} }`);

    expect(offenders, 'Arabic text with tracking, which breaks the letter joins').toEqual([]);
  });

  it('faux bold is switched off for Arabic, so a 700 or a <strong> clamps to a real weight', () => {
    expect(globals).toMatch(/html\[lang="ar"\]\s*\{[^}]*font-synthesis-weight\s*:\s*none/);
    expect(globals).toMatch(/html\[lang="ar"\]\s*\{[^}]*font-synthesis-style\s*:\s*none/);
  });

  it('Arabic text resets any tracking inherited from a Latin rule', () => {
    expect(globals).toMatch(
      /html\[lang="ar"\]\s*:lang\(ar\):not\(\[lang="en"\]\):not\(\[dir="ltr"\]\)\s*\{[^}]*letter-spacing\s*:\s*normal/
    );
  });

  it('the vg-* labels set Arabic tracking to zero instead of inheriting it', () => {
    // `inherit` was the old rule: it took whatever the parent happened to set,
    // so any tracked ancestor put the tracking straight back on Arabic text.
    const declarations = arabicDeclarations(vg, 'letter-spacing');

    expect(declarations.length, 'no Arabic letter-spacing rule in vg.css').toBeGreaterThan(0);
    const offenders = declarations
      .filter((d) => !/^(0|normal)$/.test(d.value))
      .map((d) => `${d.selector} { letter-spacing: ${d.value} }`);

    expect(offenders, 'Arabic vg-* labels keeping their .20em-.32em tracking').toEqual([]);
  });

  it('the Arabic display rule keeps a weight Cairo actually has', () => {
    const display = arabicDeclarations(vg, 'font-weight').filter((d) =>
      d.selector.startsWith('[dir="rtl"] .vg-display')
    );

    expect(display.length).toBeGreaterThan(0);
    for (const { value } of display) {
      expect(CAIRO_WEIGHTS.has(value), `font-weight: ${value}`).toBe(true);
    }
  });

  it('the page font follows the document language', () => {
    expect(globals).toMatch(/html\[lang="en"\]\s*\{\s*--app-font\s*:\s*var\(--font-en\)\s*\}/);
    expect(globals).toMatch(/html\[lang="ar"\]\s*\{\s*--app-font\s*:\s*var\(--font-ar\)\s*\}/);
    expect(globals).toMatch(/body\s*\{[^}]*font-family\s*:\s*var\(--app-font/);
    // the shell around the providers still gets a dynamic viewport height
    expect(responsive).toMatch(/\.locale-scope\s*\{\s*min-height:\s*100dvh/);
  });
});
