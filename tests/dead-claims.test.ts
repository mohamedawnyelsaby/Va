// @vitest-environment node
//
// PI-12: a dead section advertised invented prices.
//
// src/components/sections/popular-destinations.tsx listed six cities with a Pi
// price beside each - "Dubai 1,200 π" and so on - and nothing imported it. The
// prices were fabricated: no supplier, no rate, no booking. The file is deleted;
// this test is what stops the claim coming back.
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();

function componentFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {componentFiles(path, out);}
    else if (entry.endsWith('.tsx') && !entry.includes('.test.')) {out.push(path);}
  }
  return out;
}

describe('no invented prices', () => {
  it('no component in the tree hardcodes a price for a destination', () => {
    const offenders: string[] = [];
    for (const file of componentFiles(join(ROOT, 'src'))) {
      const text = readFileSync(file, 'utf8');
      // A Pi amount next to a city name in a literal list: `{ city: 'Dubai', ...
      // price: '1,200 π' ... }`. The π sign is what a fabricated price always
      // carried, and no live component shows one.
      if (/city:\s*'[^']+'[^}]*π/.test(text)) {offenders.push(file);}
    }
    expect(offenders).toEqual([]);
  });

  it('the deleted section stays deleted', () => {
    expect(existsSync(join(ROOT, 'src/components/sections/popular-destinations.tsx'))).toBe(false);
  });
});
