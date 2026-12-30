// @vitest-environment node
//
// FE-19: every page header sat 4px under the fixed bar.
//
// The bar is `--navH` (64px plus the top safe-area inset, responsive.css:25) and
// every page started at a flat 60px. The row's proof is a boundingBox comparison
// at 12 routes, which needs B0-2; this is the source half - no page positions
// itself under the bar with a number that is not the bar's own height.
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {walk(path, out);}
    else if (/\.(tsx|css)$/.test(entry)) {out.push(path);}
  }
  return out;
}

const files = walk(join(ROOT, 'src')).map((p) => p.slice(ROOT.length + 1));

describe('page headers clear the fixed bar', () => {
  it('no page starts at a flat 60px', () => {
    const offenders = files
      .filter((rel) => !rel.includes('.test.'))
      .filter((rel) => /paddingTop: '60px'|padding-top: 60px/.test(readFileSync(join(ROOT, rel), 'utf8')));
    expect(offenders).toEqual([]);
  });

  it('the pages that clear the bar read the bar height', () => {
    const users = files.filter((rel) => !rel.includes('.test.') && /paddingTop: 'var\(--navH\)'|padding-top: var\(--navH\)/.test(readFileSync(join(ROOT, rel), 'utf8')));
    // The 21 pages and one component the lane report named.
    expect(users.length).toBeGreaterThanOrEqual(21);
  });

  it('the bar height already carries the top inset, so nothing adds it twice', () => {
    const responsive = readFileSync(join(ROOT, 'src/app/responsive.css'), 'utf8');
    expect(responsive).toMatch(/--navH:\s*calc\(64px \+ var\(--safe-t\)\)/);
    // A page that also added env(safe-area-inset-top) would clear the bar by the
    // inset twice on a notched phone.
    const doubled = files
      .filter((rel) => !rel.includes('.test.'))
      .filter((rel) => /paddingTop: 'calc\(var\(--navH\) \+ env\(safe-area-inset-top/.test(readFileSync(join(ROOT, rel), 'utf8')));
    expect(doubled).toEqual([]);
  });
});
