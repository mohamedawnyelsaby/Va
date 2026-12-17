// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { isShareToken, newShareToken, shareLookupWhere } from '@/lib/plan/share';
import { PLAN_LIMIT_PER_DAY, quotaState } from '@/lib/plan/quota';
import { forgetAll, recall, remember } from '@/lib/plan/dedupe';

describe('share tokens', () => {
  it('is 32 hex characters and never repeats', () => {
    const tokens = new Set(Array.from({ length: 200 }, () => newShareToken()));
    expect(tokens.size).toBe(200);
    for (const token of tokens) {
      expect(token).toMatch(/^[a-f0-9]{32}$/);
      expect(isShareToken(token)).toBe(true);
    }
  });

  it('rejects anything that is not a token, including a trip id', () => {
    expect(isShareToken('')).toBe(false);
    expect(isShareToken('clx1234567890')).toBe(false);
    expect(isShareToken('A'.repeat(32))).toBe(false);
    expect(isShareToken('a'.repeat(31))).toBe(false);
  });

  it('a revoked share cannot be found: the lookup itself requires sharing and an active trip', () => {
    expect(shareLookupWhere('a'.repeat(32))).toEqual({
      shareToken: 'a'.repeat(32),
      shareEnabled: true,
      status: 'active',
    });
  });
});

describe('the free daily quota', () => {
  const now = new Date('2026-12-18T12:00:00Z');
  const hoursAgo = (h: number) => new Date(now.getTime() - h * 3600_000);

  it('starts with the whole allowance', () => {
    expect(quotaState([], now)).toEqual({
      used: 0,
      limit: PLAN_LIMIT_PER_DAY,
      remaining: PLAN_LIMIT_PER_DAY,
      resetAt: null,
    });
  });

  it('names the reset time once the allowance is gone', () => {
    const state = quotaState([hoursAgo(5), hoursAgo(4), hoursAgo(3), hoursAgo(2), hoursAgo(1)], now);
    expect(state.remaining).toBe(0);
    expect(state.resetAt?.toISOString()).toBe('2026-12-19T07:00:00.000Z');
  });

  it('ignores trips older than the window', () => {
    const state = quotaState([hoursAgo(30), hoursAgo(29), hoursAgo(2)], now);
    expect(state.used).toBe(1);
    expect(state.remaining).toBe(PLAN_LIMIT_PER_DAY - 1);
  });
});

describe('the request dedupe', () => {
  it('hands back the first answer for the same request id', () => {
    forgetAll();
    remember('req-1', { tripId: 't1' }, 1_000);
    expect(recall('req-1', 2_000)).toEqual({ tripId: 't1' });
  });

  it('forgets after ten minutes', () => {
    forgetAll();
    remember('req-2', { tripId: 't2' }, 1_000);
    expect(recall('req-2', 1_000 + 10 * 60 * 1000 + 1)).toBeNull();
  });

  it('keeps different requests apart', () => {
    forgetAll();
    remember('req-a', { tripId: 'a' }, 1_000);
    expect(recall('req-b', 1_000)).toBeNull();
  });
});
