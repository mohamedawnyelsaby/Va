// @vitest-environment node
// The planner adds a check line of its own when the model sends none, and that
// line is stored in English because that is the sentence the generator wrote.
// On a page in Arabic it must not appear in English, and a check the model did
// write must be left exactly as it is.
import { describe, it, expect } from 'vitest';
import { checkText, planWords } from './words';
import { DEFAULT_CHECK } from '@/lib/plan/schema';

describe('the check line on a plan', () => {
  it('shows the planner own line in the page language', () => {
    const ar = planWords('ar');
    const en = planWords('en');
    expect(checkText(DEFAULT_CHECK, ar)).toBe(ar.defaultCheck);
    expect(checkText(DEFAULT_CHECK, ar)).not.toMatch(/[A-Za-z]{4,}/);
    expect(checkText(DEFAULT_CHECK, en)).toBe(DEFAULT_CHECK);
  });

  it('leaves a check the model wrote alone', () => {
    const ar = planWords('ar');
    const written = 'ساعات المتحف: تأكّد من الموقع قبل الزيارة.';
    expect(checkText(written, ar)).toBe(written);
  });
});
