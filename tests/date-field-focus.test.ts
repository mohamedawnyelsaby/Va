// @vitest-environment node
//
// FE-30: the home date fields had an invisible focus ring.
//
// The real <input type="date"> sits at opacity 0 inside `.sfield`, which is what
// makes the native picker work. The only focus feedback was a border colour that
// moves a pixel or two and reads as nothing. The wrapper now takes an outline,
// which does not shift layout the way a border would.
//
// The row's proof is a Tab-and-measure run plus a screenshot, which needs B0-2.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const css = readFileSync(join(process.cwd(), 'src/app/[locale]/page.module.css'), 'utf8');

describe('the date field on the home page', () => {
  it('shows a ring on the wrapper when the input has focus', () => {
    const rule = css.split('\n').find((l) => l.startsWith('.sfield:focus-within'));
    expect(rule, 'no .sfield:focus-within rule').toBeTruthy();
    expect(rule).toMatch(/outline:\s*2px solid var\(--g\)/);
    expect(rule).toMatch(/outline-offset:\s*2px/);
  });

  it('keeps the input itself invisible, which is what the native picker needs', () => {
    // The opacity trick is inline on the two date inputs (page.tsx:238,249), not
    // in the stylesheet: the ring goes on the wrapper, the input stays clear.
    const page = readFileSync(join(process.cwd(), 'src/app/[locale]/page.tsx'), 'utf8');
    expect(page.match(/type="date"/g) ?? []).toHaveLength(2);
    expect(page.match(/opacity: 0/g) ?? []).toHaveLength(2);
  });
});
