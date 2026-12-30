// @vitest-environment node
//
// The number on the screen is the number a person agreed to. The charge carries
// up to 7 decimals, so a display that rounds to nearest can show less than the
// wallet is asked for. It rounds UP instead: never smaller than the charge, and
// never more than a hundredth above it (PAY-6).
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { formatPi } from '@/lib/utils';
import { roundPi } from '@/lib/pricing';

beforeEach(() => {
  process.env.PI_PER_USD = '3.1416';
});
afterEach(() => {
  delete process.env.PI_PER_USD;
});

const shownValue = (text: string) => Number(text.replace(/[^0-9.]/g, ''));

describe('formatPi', () => {
  it('never displays a total smaller than the charge', () => {
    const charged = roundPi(109.99 * 3.1416); // 345.544584 Pi
    const shown = shownValue(formatPi(charged));

    expect(shown).toBeGreaterThanOrEqual(charged);
    expect(shown - charged).toBeLessThan(0.01);
  });

  it('trims the trailing zeros instead of padding the number', () => {
    // The rule is "never below the charge, and no padding": a whole number keeps
    // no decimals, a half keeps one, and a charge with more decimals is rounded
    // up to the hundredth.
    expect(formatPi(792)).toBe('π 792');
    expect(formatPi(12.5)).toBe('π 12.5');
    expect(formatPi(345.544584)).toBe('π 345.55');
  });
});
