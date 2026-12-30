// @vitest-environment node
//
// FE-26: dead components still in the tree, carrying claims the app removed.
//
// The header and bottom-nav copies under src/components/ were superseded by the
// ones under src/components/layout/ and imported by nothing. The three section
// components were the same story, and they carried claims the app no longer
// makes: "24/7 human concierge", "47M+ active users", "0% hidden fees".
//
// The assertions are about the claims, not only the files: a claim that moves to
// another component has to fail here too.
import { describe, it, expect } from 'vitest';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();

const DELETED = [
  'src/components/Header.tsx',
  'src/components/Header.module.css',
  'src/components/BottomNav.tsx',
  'src/components/BottomNav.module.css',
  'src/components/sections/features.tsx',
  'src/components/sections/how-it-works.tsx',
  'src/components/sections/pi-integration.tsx',
];

const CLAIMS = [/24\/7/, /47M|47 million/i, /0%\s*hidden|hidden fees/i];

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {sourceFiles(path, out);}
    else if (/\.(ts|tsx)$/.test(entry)) {out.push(path);}
  }
  return out;
}

describe('dead components and their claims', () => {
  it('the dead files are gone', () => {
    for (const path of DELETED) {expect(existsSync(join(ROOT, path)), path).toBe(false);}
  });

  it('no file in src carries a removed claim', () => {
    const offenders: string[] = [];
    for (const file of sourceFiles(join(ROOT, 'src'))) {
      const text = readFileSync(file, 'utf8');
      for (const claim of CLAIMS) {
        if (claim.test(text)) {offenders.push(`${file.replace(ROOT + '/', '')} matches ${claim}`);}
      }
    }
    expect(offenders).toEqual([]);
  });

  it('the live header and bottom nav are untouched', () => {
    expect(existsSync(join(ROOT, 'src/components/layout/navbar.tsx'))).toBe(true);
    expect(existsSync(join(ROOT, 'src/components/layout/BottomNav.tsx'))).toBe(true);
  });
});
