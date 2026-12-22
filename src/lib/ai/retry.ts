// src/lib/ai/retry.ts
// How the AI endpoints spend their attempts.
//
// The providers fail in two different ways and they need different answers:
//
// - "High demand" and 5xx come back in a second or two and are usually gone by
//   the next try. Retrying those is nearly free and it is the only thing that
//   keeps a plan working when the only configured provider is at capacity.
// - A timeout is not a capacity spike. The model was working, just slowly, and
//   asking the same model again buys the same wait. Those move on instead.
//
// Everything here is bounded by the caller's deadline, so the route's refund
// path still runs inside maxDuration.

/** First wait, before the first retry. Doubles each attempt up to the max. */
export const BACKOFF_BASE_MS = 400;
export const BACKOFF_MAX_MS = 2_000;

/**
 * The wait before the next try, with jitter.
 *
 * Jitter is the point: a spike is not one request's problem, and every caller
 * retrying on the same beat would hit the provider in a wave. Half the ceiling
 * is fixed, half is random, so two callers waiting on the same attempt do not
 * arrive together.
 */
export function backoffMs(attempt: number, random: () => number = Math.random): number {
  const ceiling = Math.min(BACKOFF_MAX_MS, BACKOFF_BASE_MS * 2 ** Math.max(0, attempt - 1));
  const floor = ceiling / 2;
  return Math.round(floor + random() * (ceiling - floor));
}

/**
 * Whether this failure is worth another try on the same model: the provider
 * refused to work (capacity, rate limit, gateway), rather than working slowly.
 */
export function capacityFailure(status: number, message?: string): boolean {
  if (status === 429 || status >= 500) {return true;}
  if (!message) {return false;}
  return /high demand|overloaded|over capacity|unavailable|try again later/i.test(message);
}

/**
 * How long this attempt may take.
 *
 * A share of what is left, divided by the models still waiting their turn, so
 * one slow model cannot spend the whole deadline and leave the rest untried.
 * Never below the minimum (a shorter attempt cannot produce anything) and never
 * above the caller's cap.
 */
export function attemptTimeoutMs(args: {
  remainingMs: number;
  slotsLeft: number;
  capMs: number;
  minimumMs: number;
}): number {
  const share = Math.floor(args.remainingMs / Math.max(1, args.slotsLeft));
  return Math.max(args.minimumMs, Math.min(args.capMs, share));
}

export const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
