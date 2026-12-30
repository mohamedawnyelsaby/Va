// @vitest-environment node
//
// A route that declares maxDuration = 60 is killed at 60s. If the internal
// deadline can run past it, the kill lands before the refund path, and the day's
// AI budget is spent on an answer nobody received. This test does the arithmetic
// from the constants themselves, so a constant raised later cannot quietly break
// the ceiling (DATA-2).
import { describe, it, expect } from 'vitest';
import { ATTEMPT_RESERVE_MS, TOTAL_TIMEOUT_MS } from '@/lib/plan/generate';
import { FETCH_TIMEOUT_MS, GEMINI_MODELS, GEMINI_TIMEOUT_MS } from '@/lib/ai/travel-timeouts';
import { maxDuration as planMaxDuration } from '@/app/api/plan/generate/route';
import { maxDuration as travelMaxDuration } from '@/app/api/ai/travel/route';

describe('the internal budget fits inside maxDuration', () => {
  it('the plan path finishes inside its own deadline with room to refund', () => {
    expect(planMaxDuration).toBe(60);
    const worstCase = TOTAL_TIMEOUT_MS + ATTEMPT_RESERVE_MS;
    expect(worstCase).toBeLessThan(planMaxDuration * 1000);
    // State the figure, so a change to either constant shows up in the failure.
    expect({ TOTAL_TIMEOUT_MS, ATTEMPT_RESERVE_MS, worstCase }).toEqual({
      TOTAL_TIMEOUT_MS: 50_000,
      ATTEMPT_RESERVE_MS: 2_000,
      worstCase: 52_000,
    });
  });

  it('the travel path tries every model and the fetch inside its own deadline', () => {
    expect(travelMaxDuration).toBe(60);
    const worstCase = GEMINI_MODELS.length * GEMINI_TIMEOUT_MS + FETCH_TIMEOUT_MS;
    expect(worstCase).toBeLessThan(travelMaxDuration * 1000);
    expect({ models: GEMINI_MODELS.length, GEMINI_TIMEOUT_MS, FETCH_TIMEOUT_MS, worstCase }).toEqual({
      models: 2,
      GEMINI_TIMEOUT_MS: 8_000,
      FETCH_TIMEOUT_MS: 15_000,
      worstCase: 31_000,
    });
  });
});
