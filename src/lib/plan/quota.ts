// src/lib/plan/quota.ts
// The free tier: five saved plans in a rolling 24 hours. The cap lives here and
// nowhere else, so a paid tier later is a one-line change (see the design).
// Guests are not counted here: their limit is the per-IP rate limit, and their
// plans are never stored.

export const PLAN_LIMIT_PER_DAY = 5;
export const PLAN_WINDOW_MS = 24 * 60 * 60 * 1000;

export interface QuotaState {
  used: number;
  limit: number;
  remaining: number;
  /** When the next plan unlocks, or null when one is available now. */
  resetAt: Date | null;
}

export function quotaState(createdAt: Date[], now: Date = new Date()): QuotaState {
  const since = now.getTime() - PLAN_WINDOW_MS;
  const inWindow = createdAt
    .filter((date) => date.getTime() > since)
    .sort((a, b) => a.getTime() - b.getTime());
  const remaining = Math.max(0, PLAN_LIMIT_PER_DAY - inWindow.length);
  const resetAt =
    remaining === 0 && inWindow.length > 0
      ? new Date(inWindow[0].getTime() + PLAN_WINDOW_MS)
      : null;
  return { used: inWindow.length, limit: PLAN_LIMIT_PER_DAY, remaining, resetAt };
}
