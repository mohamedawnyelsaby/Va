// @vitest-environment node
//
// FE-21: RTL mirroring gaps.
//
// The app already has one mechanism for this - the `vg-arrow` class, whose rule
// at globals.css:570 flips a glyph under [dir="rtl"] - used at dashboard:245. The
// other arrows never got the class, and eight styles used physical sides, so an
// Arabic page kept left-to-right arrows and right-aligned text.
//
// The row's proof is a computed-style run on /ar, which needs B0-2; this is the
// source half.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');

describe('arrows mirror', () => {
  it('the rule that flips them is still there', () => {
    expect(read('src/app/globals.css')).toContain('[dir="rtl"] .vg-arrow{transform:scaleX(-1)}');
  });

  it.each([
    ['src/components/ui/Breadcrumb.tsx', 'ChevronRight'],
    ['src/app/[locale]/bookings/page.tsx', 'ChevronLeft'],
    ['src/app/[locale]/bookings/page.tsx', 'ChevronRight'],
    ['src/app/[locale]/dashboard/page.tsx', 'ArrowRight'],
    ['src/app/[locale]/plan/page.tsx', '›'],
  ])('%s: %s carries the class', (file, glyph) => {
    const source = read(file);
    const line = source.split('\n').find((l) => l.includes(glyph) && l.includes('<'));
    expect(line, `no line renders ${glyph} in ${file}`).toBeTruthy();
    expect(line).toContain('vg-arrow');
  });

  it('the plan screen back glyphs carry it too', () => {
    const source = read('src/components/plan/PlanScreen.tsx');
    const glyphs = source.split('\n').filter((l) => l.includes('‹'));
    expect(glyphs.length).toBeGreaterThanOrEqual(2);
    for (const line of glyphs) {expect(line).toContain('vg-arrow');}
  });
});

describe('alignments are logical, not physical', () => {
  const NAMED = [
    'src/app/components/PaymentFlow.tsx',
    'src/app/[locale]/dashboard/page.tsx',
    'src/app/[locale]/bookings/page.tsx',
    'src/app/[locale]/wallet/page.tsx',
    'src/app/[locale]/search/page.tsx',
    'src/app/[locale]/hotels/[id]/page.tsx',
    'src/components/ui/ImageLightbox.tsx',
  ];

  it.each(NAMED)('%s uses no physical side', (file) => {
    const offenders = read(file).split('\n')
      .map((line, i) => ({ line, n: i + 1 }))
      .filter(({ line }) => /textAlign: 'right'|textAlign: 'left'|marginLeft:|marginRight:/.test(line))
      .map(({ line, n }) => `${file}:${n} ${line.trim().slice(0, 80)}`);
    expect(offenders).toEqual([]);
  });
});
