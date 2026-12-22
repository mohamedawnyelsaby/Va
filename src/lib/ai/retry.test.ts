import { describe, expect, it } from 'vitest';
import {
  attemptTimeoutMs,
  backoffMs,
  capacityFailure,
  BACKOFF_BASE_MS,
  BACKOFF_MAX_MS,
} from './retry';

describe('backoffMs', () => {
  it('grows with each attempt and stops at the cap', () => {
    expect(backoffMs(1, () => 1)).toBe(BACKOFF_BASE_MS);
    expect(backoffMs(2, () => 1)).toBe(800);
    expect(backoffMs(3, () => 1)).toBe(1_600);
    expect(backoffMs(9, () => 1)).toBe(BACKOFF_MAX_MS);
  });

  it('jitters, so callers hitting the same spike do not retry in a wave', () => {
    expect(backoffMs(2, () => 0)).toBe(400);
    expect(backoffMs(2, () => 0.999)).toBeGreaterThan(backoffMs(2, () => 0));
    expect(backoffMs(2, () => 0)).toBeGreaterThanOrEqual(BACKOFF_BASE_MS / 2);
  });
});

describe('capacityFailure', () => {
  it('is true when the provider refused to work', () => {
    expect(capacityFailure(429)).toBe(true);
    expect(capacityFailure(500)).toBe(true);
    expect(capacityFailure(503, 'This model is currently experiencing high demand.')).toBe(true);
    expect(capacityFailure(200, 'The model is overloaded, please try again later')).toBe(true);
  });

  it('is false for a request the provider understood and refused', () => {
    expect(capacityFailure(400, 'invalid argument')).toBe(false);
    expect(capacityFailure(200, 'empty response')).toBe(false);
    expect(capacityFailure(404)).toBe(false);
  });
});

describe('attemptTimeoutMs', () => {
  it('splits what is left between the models still waiting their turn', () => {
    expect(attemptTimeoutMs({ remainingMs: 48_000, slotsLeft: 2, capMs: 35_000, minimumMs: 3_000 })).toBe(24_000);
    expect(attemptTimeoutMs({ remainingMs: 48_000, slotsLeft: 1, capMs: 35_000, minimumMs: 3_000 })).toBe(35_000);
  });

  it('never drops below the minimum or rises above the cap', () => {
    expect(attemptTimeoutMs({ remainingMs: 4_000, slotsLeft: 4, capMs: 35_000, minimumMs: 3_000 })).toBe(3_000);
    expect(attemptTimeoutMs({ remainingMs: 60_000, slotsLeft: 1, capMs: 20_000, minimumMs: 3_000 })).toBe(20_000);
  });
});
