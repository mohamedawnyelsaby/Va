// @vitest-environment node
//
// FE-14: a city name went into a query string unencoded, so a city called
// "A&B" produced ?city=A&B - which the receiving page reads as city "A" plus a
// stray parameter. Three places build that link.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();

const SITES = [
  'src/app/[locale]/search/page.tsx',
  'src/app/[locale]/cities/page.tsx',
  'src/app/[locale]/hotels/[id]/page.tsx',
  'src/app/[locale]/page.tsx',
];

describe('city links', () => {
  it('encode the city name wherever it enters a query string', () => {
    const offenders: string[] = [];
    for (const path of SITES) {
      const text = readFileSync(join(ROOT, path), 'utf8');
      for (const line of text.split('\n')) {
        if (!line.includes('?city=')) {continue;}
        if (!line.includes('encodeURIComponent')) {offenders.push(`${path}: ${line.trim().slice(0, 90)}`);}
      }
    }
    expect(offenders).toEqual([]);
  });

  it('a name with an ampersand survives the round trip', () => {
    const encoded = encodeURIComponent('A&B');
    expect(encoded).toBe('A%26B');
    expect(new URLSearchParams(`city=${encoded}`).get('city')).toBe('A&B');
  });
});
