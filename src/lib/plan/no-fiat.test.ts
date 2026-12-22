// @vitest-environment node
// Pi's rule is that every amount a traveller sees in this app is in Pi. A fiat
// figure in the planner would also need an exchange rate the app does not have,
// so the planner's interface must not contain one at all. This test fails the
// build the day someone types USD, EUR or EGP into a planner screen.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const PLANNER_UI = [
  'src/components/plan/PlanView.tsx',
  'src/components/plan/PlanScreen.tsx',
  'src/components/plan/words.ts',
  'src/lib/plan/display.ts',
  'src/app/[locale]/plan/page.tsx',
  'src/app/[locale]/t/[token]/page.tsx',
];

describe('the planner interface', () => {
  it('shows no fiat currency anywhere', () => {
    for (const file of PLANNER_UI) {
      const source = readFileSync(file, 'utf8');
      expect(source, `${file} must not name a fiat currency`).not.toMatch(/\b(USD|EUR|EGP)\b/);
    }
  });

  it('asks for no amount of money at all', () => {
    const page = readFileSync('src/app/[locale]/plan/page.tsx', 'utf8');
    expect(page).toContain('budget: null');
    expect(page).not.toMatch(/words\.budget\b/);
  });
});
