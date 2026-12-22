import { expect, it } from 'vitest';
import { planOutputTokens } from '@/lib/ai/daily-ceiling';
import { MAX_TRIP_DAYS } from './schema';

it('gives a longer trip more room, within the cap', () => {
  expect(planOutputTokens(2)).toBe(3000);
  expect(planOutputTokens(10)).toBe(8500);
  expect(MAX_TRIP_DAYS).toBe(10);
});
