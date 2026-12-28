// @vitest-environment node
//
// F6. On /ar the typeface changed page by page and block by block, because
// roughly 150 inline declarations pinned a Latin-only family
// (var(--font-dm-sans), var(--font-cormorant)) that Arabic text cannot render
// in, so the browser silently fell back to its default Arabic face. The one
// place that already did it right is inputBase in src/lib/tokens.ts:
// fontFamily: 'var(--app-font, var(--font-ar))'.
//
// The fix keeps English byte-identical and gives Arabic the Arabic font, by
// resolving two locale-aware tokens in globals.css. This test is the guard:
// no source file may pin a Latin-only family again, and the two mappings must
// stay in globals.css for both languages.
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const SRC = join(process.cwd(), 'src');
const GLOBALS = join(SRC, 'app', 'globals.css');

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      sourceFiles(full, out);
    } else if (/\.(ts|tsx|css)$/.test(entry) && !/\.test\.(ts|tsx)$/.test(entry)) {
      out.push(full);
    }
  }
  return out;
}

const LATIN_ONLY = ['var(--font-dm-sans)', 'var(--font-cormorant)'];

describe('the locale decides the typeface', () => {
  it('no source file pins a Latin-only family outside the token definitions', () => {
    const offenders: string[] = [];
    for (const file of sourceFiles(SRC)) {
      if (file === GLOBALS) {continue;} // the token definitions live here
      const text = readFileSync(file, 'utf8');
      for (const token of LATIN_ONLY) {
        if (text.includes(token)) {
          offenders.push(`${relative(process.cwd(), file)}: ${token}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it('globals.css sends both families to the Arabic font under html[lang="ar"]', () => {
    const css = readFileSync(GLOBALS, 'utf8');
    const arRules = css.match(/html\[lang="ar"\]\{[^}]*\}/g) ?? [];
    const arFonts = arRules.find((rule) => rule.includes('--font-ui')) ?? '';
    expect(arFonts).toContain('--font-ui:var(--font-ar)');
    expect(arFonts).toContain('--font-display:var(--font-ar)');
  });

  it('globals.css resolves both to the exact family they replaced for English', () => {
    const css = readFileSync(GLOBALS, 'utf8');
    const enRules = css.match(/html\[lang="en"\]\{[^}]*\}/g) ?? [];
    const enFonts = enRules.find((rule) => rule.includes('--font-ui')) ?? '';
    expect(enFonts).toContain('--font-ui:var(--font-dm-sans)');
    expect(enFonts).toContain('--font-display:var(--font-cormorant)');
    // and a page with no lang still gets the Latin families, never an
    // unresolved custom property
    expect(css).toMatch(/:root\{[^}]*--font-ui:var\(--font-dm-sans\)/);
    expect(css).toMatch(/:root\{[^}]*--font-display:var\(--font-cormorant\)/);
  });
});
