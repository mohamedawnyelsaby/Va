// @vitest-environment node
//
// FE-10: tap targets under 44x44.
//
// Ten controls were drawn smaller than a fingertip: the bell (36), the theme
// switch (40x22), the AI send and mic buttons (36), the calendar arrows (30),
// the search back button (33), the header pills, the plan's segmented control
// (40), the bookings pagination (38x38) and the review stars. The row's proof is
// a boundingBox() run at 390x844, which needs B0-2; this is the source half -
// every one of the ten declares the 44px floor, or, where growing the box would
// move a drawn part, a 44x44 hit area around it.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const read = (path: string) => readFileSync(join(ROOT, path), 'utf8');

/** The declarations of one rule, matched from its selector to the closing brace. */
const rule = (css: string, selector: string): string => {
  const at = css.search(new RegExp(`${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{`));
  expect(at, `no rule for ${selector}`).toBeGreaterThanOrEqual(0);
  const open = css.indexOf('{', at);
  const close = css.indexOf('}', open);
  return css.slice(open + 1, close);
};

const FLOOR = /min-width:\s*44px/;
const HEIGHT = /min-height:\s*44px/;

describe('tap targets', () => {
  const globals = read('src/app/globals.css');

  const iconRules = ['.notif-btn', '.ai-send', '.mic-btn', '.cal-nb', '.sr-back'];
  for (const selector of iconRules) {
    it(`${selector} is 44 by 44`, () => {
      const body = rule(globals, selector);
      expect(body).toMatch(FLOOR);
      expect(body).toMatch(HEIGHT);
    });
  }

  it('the theme switch keeps its drawn size and takes a 44x44 hit area', () => {
    const body = rule(globals, '.tgl');
    expect(body).toMatch(/width:40px/);
    expect(body).toMatch(/height:22px/);
    const hit = rule(globals, '.tgl::before');
    expect(hit).toMatch(/width:44px/);
    expect(hit).toMatch(/height:44px/);
  });

  it('the header pill is at least 44 tall', () => {
    expect(rule(globals, '.pill')).toMatch(HEIGHT);
  });

  it('the plan segmented control is at least 44 tall', () => {
    expect(rule(read('src/components/plan/plan.module.css'), '.segBtn')).toMatch(HEIGHT);
  });

  it('the bookings pagination is 44 by 44', () => {
    const page = read('src/app/[locale]/bookings/page.tsx');
    expect(page).toMatch(/width: '44px', height: '44px'/);
    expect(page).not.toMatch(/width: '38px', height: '38px'/);
  });

  it('the review stars pad out to a fingertip', () => {
    const modal = read('src/components/ui/ReviewModal.tsx');
    const star = modal.slice(modal.indexOf('{/* Stars:'));
    expect(star).toMatch(/padding: '0\.5rem', minWidth: '44px'/);
  });
});
