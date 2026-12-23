// @vitest-environment node
//
// Phase 1 review rows 5, 6, 7, 8 and 12 (PR 1a). Each check below failed on
// 73200bb before its fix and reads the same source the browser gets, because
// these five defects are all "the code says the wrong thing" rather than a
// runtime branch: a Latin-only font on an Arabic input, a hardcoded colour that
// misses the accessible token, a 36px hit area, a clickable div, a second
// <main> inside the layout's <main>.
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'fs';
import path from 'path';
import { inputBase } from '@/lib/tokens';

const SRC = path.join(process.cwd(), 'src');
const read = (rel: string) => readFileSync(path.join(SRC, rel), 'utf8');

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) {walk(full, out);}
    else {out.push(full);}
  }
  return out;
}

const files = walk(SRC);
const isTest = (f: string) => /\.test\.(ts|tsx)$/.test(f);
const code = files
  .filter((f) => /\.(ts|tsx)$/.test(f) && !isTest(f))
  .map((f) => ({ rel: path.relative(SRC, f), text: readFileSync(f, 'utf8') }));

/** A font stack that can render Arabic: the locale font, or Cairo as fallback. */
const ARABIC_CAPABLE = /var\(--app-font|var\(--font-ar\)/;

describe('row 5: inputs that set a font can render Arabic', () => {
  it('the shared input style does not pin the Latin-only face', () => {
    expect(String(inputBase.fontFamily)).toMatch(ARABIC_CAPABLE);
  });

  it('no input style object pins the Latin-only face', () => {
    const offenders: string[] = [];
    for (const { rel, text } of code) {
      // `const inputStyle: React.CSSProperties = { ... fontFamily: '...' }`
      for (const m of text.matchAll(/const inputStyle[\s\S]{0,600}?fontFamily:\s*'([^']+)'/g)) {
        if (!ARABIC_CAPABLE.test(m[1])) {offenders.push(`${rel}: ${m[1]}`);}
      }
    }
    expect(offenders).toEqual([]);
  });

  it('every search box in the app uses the locale font', () => {
    const offenders: string[] = [];
    for (const { rel, text } of code) {
      for (const m of text.matchAll(/<input[\s\S]{0,400}?fontFamily:\s*'([^']+)'/g)) {
        if (!ARABIC_CAPABLE.test(m[1])) {offenders.push(`${rel}: ${m[1]}`);}
      }
    }
    expect(offenders).toEqual([]);
  });
});

describe('row 6: status and error colours come from the accessible tokens', () => {
  // #10b981 is 2.54:1 on white and #ef4444 is 3.76:1 — both under WCAG AA for
  // text. --green (#167E3C) and --red (#D71212) are the light-theme values that
  // pass; every component must read the token, never the literal.
  const FAILING = ['#10b981', '#ef4444', '#22c55e', '#dc2626', '#f87171'];

  it('no component writes a failing status colour as a literal', () => {
    const offenders: string[] = [];
    for (const { rel, text } of code) {
      for (const hex of FAILING) {
        if (text.includes(hex)) {offenders.push(`${rel}: ${hex}`);}
      }
    }
    expect(offenders).toEqual([]);
  });

  it('the light theme defines the tokens those components now read', () => {
    const css = read('app/globals.css');
    const light = css.slice(css.indexOf('[data-theme="light"]'));
    expect(light).toMatch(/--red:#D71212/);
    expect(light).toMatch(/--green:#167E3C/);
  });

  it('the light-theme destructive token matches --red instead of #ef4444', () => {
    // white on #ef4444 is 3.76:1; on #D71212 it is 4.6:1.
    const css = read('app/globals.css');
    const light = css.slice(css.indexOf('[data-theme="light"]'));
    expect(light).toMatch(/--destructive:0 84% 46%/);
  });
});

describe('row 7: touch targets are at least 44px', () => {
  const responsive = read('app/responsive.css');

  it('the header pills stay 44px at 520px and below', () => {
    const small = responsive.slice(responsive.indexOf('@media (max-width: 520px)'));
    const pill = small.match(/\.hdr-r \.pill\s*\{([^}]*)\}/);
    expect(pill, '.hdr-r .pill rule inside the 520px breakpoint').not.toBeNull();
    const minHeight = pill![1].match(/min-height:\s*(\d+)px/);
    expect(Number(minHeight?.[1])).toBeGreaterThanOrEqual(44);
  });

  it('the ReviewModal close button and each star are 44px', () => {
    const modal = read('components/ui/ReviewModal.tsx');
    const sizes = [...modal.matchAll(/minWidth:\s*'(\d+)px',\s*minHeight:\s*'(\d+)px'/g)];
    // one for the close button, one for the five star buttons
    expect(sizes.length).toBeGreaterThanOrEqual(2);
    for (const [, w, h] of sizes) {
      expect(Number(w)).toBeGreaterThanOrEqual(44);
      expect(Number(h)).toBeGreaterThanOrEqual(44);
    }
  });

  it('the search clear button is 44px', () => {
    const search = read('app/[locale]/search/page.tsx');
    const clear = search.match(/aria-label=\{tr\.common\.close\}[\s\S]{0,300}?\}/);
    expect(clear, 'the clear button').not.toBeNull();
    expect(clear![0]).toMatch(/minWidth:\s*'44px'/);
    expect(clear![0]).toMatch(/minHeight:\s*'44px'/);
  });

  it('the attraction and restaurant favourite buttons are 44px', () => {
    for (const rel of ['app/[locale]/attractions/[id]/page.tsx', 'app/[locale]/restaurants/[id]/page.tsx']) {
      const text = read(rel);
      const fav = [...text.matchAll(/<button[\s\S]{0,400}?width:\s*'(\d+)px',\s*height:\s*'(\d+)px'/g)];
      expect(fav.length, `${rel} has no sized button`).toBeGreaterThan(0);
      for (const [, w, h] of fav) {
        expect(Number(w), rel).toBeGreaterThanOrEqual(44);
        expect(Number(h), rel).toBeGreaterThanOrEqual(44);
      }
    }
  });
});

describe('row 8: the language switch and mark-all-read are real controls', () => {
  const navbar = read('components/layout/navbar.tsx');

  it('each language option is a named, checkable button', () => {
    const option = navbar.match(/<button[\s\S]{0,300}?role="menuitemradio"[\s\S]{0,300}?>/);
    expect(option, 'a button with role="menuitemradio"').not.toBeNull();
    expect(navbar).toMatch(/aria-checked=\{l\.code === locale\}/);
    expect(navbar).toMatch(/type="button"/);
  });

  it('the option list is a named menu', () => {
    expect(navbar).toMatch(/role="menu"/);
    expect(navbar).toMatch(/aria-label=\{A11Y\[locale\]\?\.languageMenu/);
  });

  it('the mark-all-read control is a button, not a div', () => {
    expect(navbar).not.toMatch(/<div className="notif-mark"/);
    expect(navbar).toMatch(/<button type="button" className="notif-mark"/);
  });

  it('the stylesheet gives both controls a 44px hit area', () => {
    const css = read('app/globals.css');
    const opt = css.match(/\.lang-opt\{([^}]*)\}/);
    expect(opt![1]).toMatch(/min-height:44px/);
    const mark = css.match(/\.notif-mark\{([^}]*)\}/);
    expect(mark![1]).toMatch(/min-height:44px/);
  });
});

describe('row 12: exactly one main element per page', () => {
  it('only the [locale] layout renders a <main>', () => {
    const owners = code
      .filter(({ text }) => /<main(?=[\s>])/.test(text))
      .map(({ rel }) => rel);
    expect(owners).toEqual([path.join('app', '[locale]', 'layout.tsx')]);
  });

  it('the error and not-found bodies render inside that main, not their own', () => {
    for (const rel of ['app/[locale]/error.tsx', 'components/ui/not-found-body.tsx', 'app/[locale]/auth/error/page.tsx']) {
      const text = read(rel);
      expect(text, rel).not.toMatch(/<main(?=[\s>])/);
      expect(text, rel).toMatch(/<\/div>/);
    }
  });
});
