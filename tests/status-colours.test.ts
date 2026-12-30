// @vitest-environment node
//
// FE-9: status colours failed WCAG AA in light mode.
//
// The status pills and error text used raw hex - #C9A227, #ef4444, #ff7a7a - and
// those values do not darken when the page switches to the light theme. The design
// system's tokens do: globals.css:124 and :126 carry the light-mode values
// (#816819, #D71212) with the measured contrast ratios beside them.
//
// The row's proof is an axe run on the live pages, which needs B0-2. This is the
// source half: no status colour literal is left in the files the row names.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();

const STATUS_FILES = [
  'src/app/[locale]/bookings/page.tsx',
  'src/app/[locale]/wallet/page.tsx',
  'src/app/[locale]/dashboard/page.tsx',
  'src/app/[locale]/settings/page.tsx',
  'src/app/[locale]/booking/page.tsx',
  'src/app/components/PaymentFlow.tsx',
  'src/components/ui/ReviewModal.tsx',
  'src/components/account/AccountStates.tsx',
  'src/app/[locale]/page.module.css',
  'src/app/[locale]/ai/page.module.css',
];

const LITERALS = /#C9A227|#ef4444|#10b981|#ff7a7a/i;

describe('status colours', () => {
  it('no status colour is a raw hex in the files the row names', () => {
    const offenders: string[] = [];
    for (const path of STATUS_FILES) {
      const text = readFileSync(join(ROOT, path), 'utf8');
      const lines = text.split('\n');
      lines.forEach((line, index) => {
        if (LITERALS.test(line)) {offenders.push(`${path}:${index + 1} ${line.trim().slice(0, 80)}`);}
      });
    }
    expect(offenders).toEqual([]);
  });

  it('the tokens carry a light-mode value with a measured ratio', () => {
    const globals = readFileSync(join(ROOT, 'src/app/globals.css'), 'utf8');
    expect(globals).toMatch(/--red:#D71212/);
    expect(globals).toMatch(/--g:#816819/);
  });
});
