// src/lib/ai/daily-ceiling.ts
//
// A hard daily ceiling on what the AI endpoints may spend, in output tokens.
//
// Why it exists: /api/ai/travel and /api/plan/generate are reachable without
// signing in (a visitor can plan a trip before creating an account), and each
// one spends the owner's provider key: up to 1000 output tokens for a chat
// reply, up to 3000 for a plan. The per-IP rate limits (10/min and 8/hour) do
// not bound the total: rotating IPs removes the ceiling entirely.
//
// This ceiling is server-side, counts every caller together (one counter, not
// one per IP), and fails closed: once the day's tokens are used, both endpoints
// answer 429 with an honest "the budget is spent, it resets at ..." message
// instead of pretending to be broken. A request is charged its route's own
// maximum output before it runs, so the counter can never under-count what a
// provider may bill.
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
 * Default ceiling: 200,000 output tokens per UTC day for all callers together.
 * That is about 200 assistant replies or 66 plans — a day of real use with
 * headroom — and small enough that a rotating-IP flood costs cents a day
 * instead of whatever it can generate. Override with AI_DAILY_TOKEN_CEILING.
 */
export const DEFAULT_AI_DAILY_TOKEN_CEILING = 200_000;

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

function utcDayStart(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

const memory = new Map<string, number>();

function chargeInMemory(key: string, cost: number): number {
  // One key per UTC day, so the map can never hold more than a couple of them;
  // drop an old one rather than grow without bound.
  if (memory.size > 2) {
    for (const existing of memory.keys()) {
      if (existing !== key) {
        memory.delete(existing);
        break;
      }
    }
  }
  const total = (memory.get(key) ?? 0) + cost;
  memory.set(key, total);
  return total;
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
 * Charge one request against the day's budget and say whether it may run.
 *
 * Call this before spending anything on a provider. `allowed: false` means the
 * day's tokens are gone: the route must refuse, not retry and not fall back.
 */
export async function chargeAiBudget(route: AiSpendRoute, now: Date = new Date()): Promise<AiBudget> {
  const cost = AI_MAX_OUTPUT_TOKENS[route];
  const dayStart = utcDayStart(now);
  const key = dayStart.toISOString().slice(0, 10);
  const ceiling = aiDailyTokenCeiling();
  const spent = await charge(key, cost);
  return {
    allowed: spent <= ceiling,
    spent,
    ceiling,
    resetAt: new Date(dayStart.getTime() + DAY_MS),
  };
}
