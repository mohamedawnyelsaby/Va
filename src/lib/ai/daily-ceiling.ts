// src/lib/ai/daily-ceiling.ts
//
// A hard daily ceiling on what the AI endpoints may spend, in output tokens.
//
// Why it exists: /api/ai/travel and /api/plan/generate each spend the owner's
// provider key: up to 1000 output tokens for a chat reply, up to 3000 for a
// plan. Both need a signed-in account now (the route answers 401, and the
// planner is not public at the middleware either), but a per-IP rate limit
// still does not bound the total: rotating IPs, or many accounts, remove the
// ceiling entirely.
//
// This ceiling is server-side, counts every caller together (one counter, not
// one per IP), and fails closed: once the day's tokens are used, both endpoints
// answer 429 with an honest "the budget is spent, it resets at ..." message
// instead of pretending to be broken. A request is charged its route's own
// maximum output before it runs, so the counter can never under-count what a
// provider may bill.
//
// Two things keep that honest. A request that is refused after it was charged
// gives the charge back (refundAiBudget / refundAiUserBudget), so a rejected
// request does not spend the day; a route must therefore charge only after it
// has validated the request and identified the caller. And there is a second,
// per-person ceiling (chargeAiUserBudget) so one account cannot spend the
// shared day on its own.
//
// The counter lives in Redis (UPSTASH_REDIS_REST_URL/TOKEN, the same Upstash
// instance the rate limiter uses) so it is shared by every instance. Without
// Redis it counts per instance, which still bounds a single instance but not a
// fleet; a warning says so. A Redis error falls back to the in-memory counter
// rather than letting the ceiling disappear.

import { Redis } from '@upstash/redis';
import { logger } from '@/lib/logger';

export type AiSpendRoute = 'travel' | 'plan';

/** The most each route can ask a provider to generate, in output tokens. */
export const AI_MAX_OUTPUT_TOKENS: Record<AiSpendRoute, number> = {
  travel: 1000,
  plan: 3000,
};

/**
 * A plan grows with the trip: a fixed 3000 cut long plans off mid-JSON, and a
 * cut-off reply cannot be read at all.
 */
export function planOutputTokens(days: number): number {
  // Up to four days fit the base; that is what has been seen to work.
  return days <= 4 ? AI_MAX_OUTPUT_TOKENS.plan : Math.min(8500, 1500 + 700 * days);
}

/**
 * Default ceiling: 200,000 output tokens per UTC day for all callers together.
 * That is about 200 assistant replies or 66 plans — a day of real use with
 * headroom — and small enough that a rotating-IP flood costs cents a day
 * instead of whatever it can generate. Override with AI_DAILY_TOKEN_CEILING.
 */
export const DEFAULT_AI_DAILY_TOKEN_CEILING = 200_000;

/**
 * Default per-person ceiling: 20,000 output tokens per UTC day, twenty chat
 * replies and a tenth of the shared day. Enough for a real session of
 * questions, not enough for one account to spend everyone else's day. Override
 * with AI_DAILY_USER_TOKEN_CEILING.
 */
export const DEFAULT_AI_DAILY_USER_TOKEN_CEILING = 20_000;

const DAY_MS = 24 * 60 * 60 * 1000;
const KEY_TTL_SECONDS = 2 * 24 * 60 * 60;

const redis =
  process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN
    ? new Redis({
        url: process.env.UPSTASH_REDIS_REST_URL,
        token: process.env.UPSTASH_REDIS_REST_TOKEN,
      })
    : null;

if (!redis) {
  logger.warn(
    '⚠️ UPSTASH_REDIS_* not configured — the AI daily ceiling counts per instance only. ' +
      'Configure Redis so the ceiling is shared by every instance.'
  );
}

export interface AiBudget {
  allowed: boolean;
  /** Tokens charged for today, this request included. */
  spent: number;
  ceiling: number;
  /** When the counter starts again: the next UTC midnight. */
  resetAt: Date;
}

/** The ceiling in force. Read per call so a test or a deploy can set it. */
export function aiDailyTokenCeiling(): number {
  const raw = Number(process.env.AI_DAILY_TOKEN_CEILING);
  return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : DEFAULT_AI_DAILY_TOKEN_CEILING;
}

/** The per-person ceiling in force. Read per call, like the shared one. */
export function aiDailyUserTokenCeiling(): number {
  const raw = Number(process.env.AI_DAILY_USER_TOKEN_CEILING);
  return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : DEFAULT_AI_DAILY_USER_TOKEN_CEILING;
}

function utcDayStart(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

const memory = new Map<string, number>();

/**
 * The in-memory fallback holds one key per UTC day for the shared ceiling and
 * one per person per day, so it must never drop the day's key because someone
 * else asked. It only evicts once it passes a bound a single day of real
 * traffic cannot reach, oldest key first.
 */
const MEMORY_MAX_KEYS = 5_000;

function remember(key: string, total: number): number {
  memory.set(key, total);
  if (memory.size > MEMORY_MAX_KEYS) {
    const oldest = memory.keys().next();
    if (!oldest.done) {memory.delete(oldest.value);}
  }
  return total;
}

function chargeInMemory(key: string, cost: number): number {
  return remember(key, (memory.get(key) ?? 0) + cost);
}

function refundInMemory(key: string, cost: number): number {
  return remember(key, Math.max(0, (memory.get(key) ?? 0) - cost));
}

async function charge(key: string, cost: number): Promise<number> {
  if (redis) {
    try {
      const total = await redis.incrby(`ai-budget:${key}`, cost);
      // First write of the day sets the expiry; later ones keep it.
      if (total === cost) {await redis.expire(`ai-budget:${key}`, KEY_TTL_SECONDS);}
      return total;
    } catch (err) {
      logger.error(
        '[ai/daily-ceiling] Redis failed, counting in memory for this instance:',
        err instanceof Error ? err.message : err
      );
    }
  }
  return chargeInMemory(key, cost);
}

/**
 * Give back a charge that was taken for a request that never ran. Never below
 * zero: a refund can only undo a charge, not create credit for the next caller.
 */
async function refund(key: string, cost: number): Promise<number> {
  if (redis) {
    try {
      const total = await redis.decrby(`ai-budget:${key}`, cost);
      if (total < 0) {
        await redis.set(`ai-budget:${key}`, 0, { ex: KEY_TTL_SECONDS });
        return 0;
      }
      return total;
    } catch (err) {
      logger.error(
        '[ai/daily-ceiling] Redis refund failed, adjusting the in-memory count:',
        err instanceof Error ? err.message : err
      );
    }
  }
  return refundInMemory(key, cost);
}

/** The shared counter's key: one per UTC day. */
function dayKey(dayStart: Date): string {
  return dayStart.toISOString().slice(0, 10);
}

/** One counter per person per UTC day, next to the shared one. */
function userKey(dayStart: Date, userId: string): string {
  return `${dayKey(dayStart)}:user:${userId}`;
}

/**
 * Charge one request against the day's budget and say whether it may run.
 *
 * Call this before spending anything on a provider. `allowed: false` means the
 * day's tokens are gone: the route must refuse, not retry and not fall back.
 */
export async function chargeAiBudget(route: AiSpendRoute, now: Date = new Date(), cost: number = AI_MAX_OUTPUT_TOKENS[route]): Promise<AiBudget> {
  const dayStart = utcDayStart(now);
  const ceiling = aiDailyTokenCeiling();
  const spent = await charge(dayKey(dayStart), cost);
  return {
    allowed: spent <= ceiling,
    spent,
    ceiling,
    resetAt: new Date(dayStart.getTime() + DAY_MS),
  };
}

/**
 * Give back the charge chargeAiBudget took for this request. Call it when the
 * request is refused after the charge: nothing reached a provider, so nothing
 * was spent. It can never push the counter below zero.
 */
export async function refundAiBudget(route: AiSpendRoute, now: Date = new Date(), cost: number = AI_MAX_OUTPUT_TOKENS[route]): Promise<void> {
  await refund(dayKey(utcDayStart(now)), cost);
}

/**
 * Charge one person's share of the day and say whether they may run.
 *
 * The shared ceiling bounds what the app spends; this one bounds what one
 * account can spend of it, so a single signed-in caller cannot exhaust the
 * day for everyone else. Same fail-closed rule: `allowed: false` means refuse.
 */
export async function chargeAiUserBudget(
  route: AiSpendRoute,
  userId: string,
  now: Date = new Date(),
  cost: number = AI_MAX_OUTPUT_TOKENS[route]
): Promise<AiBudget> {
  const dayStart = utcDayStart(now);
  const ceiling = aiDailyUserTokenCeiling();
  const spent = await charge(userKey(dayStart, userId), cost);
  return {
    allowed: spent <= ceiling,
    spent,
    ceiling,
    resetAt: new Date(dayStart.getTime() + DAY_MS),
  };
}

/** The per-person counterpart of refundAiBudget. */
export async function refundAiUserBudget(
  route: AiSpendRoute,
  userId: string,
  now: Date = new Date(),
  cost: number = AI_MAX_OUTPUT_TOKENS[route]
): Promise<void> {
  await refund(userKey(utcDayStart(now), userId), cost);
}
