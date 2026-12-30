// src/lib/rate-limit.ts
// Rate limiting for sensitive / costly endpoints.
//
// - With UPSTASH_REDIS_REST_URL/TOKEN configured: Upstash sliding window,
//   shared across serverless instances (the real protection).
// - Without Redis: a per-instance in-memory fixed window. It is NOT shared
//   across instances and resets on cold start, so it only slows abuse — but
//   that is strictly better than the previous behaviour (no limiting at all).
//   A warning is logged so the missing Redis config stays visible.

import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';
import { logger } from '@/lib/logger';
import { hashId, safeError } from '@/lib/log-redact';
import { NextResponse } from 'next/server';

export type RateLimitTier =
  | 'auth'
  | 'piVerify'
  | 'paymentIp'
  | 'payment'
  | 'ai'
  | 'plan'
  | 'search'
  | 'csp'
  | 'publicRead';

// tier -> [max requests, window in seconds]
/** Exported so a test can prove every tier is actually used (SEC-M1). */
export const TIER_CONFIG: Record<RateLimitTier, [number, number]> = {
  auth: [10, 60],
  // Pi sign-in verification: many Pi Browser users share mobile-carrier IPs,
  // so this is higher than the password-flow `auth` tier.
  piVerify: [30, 60],
  // Payment endpoints are limited twice. `paymentIp` is a coarse abuse guard
  // that runs BEFORE sign-in is checked; it is generous because many Pi
  // Browser users share one mobile-carrier IP, and a 429 on /complete after
  // the user already signed the transaction leaves the booking half-paid.
  // `payment` is the real limit and is keyed by user id (see the routes).
  paymentIp: [120, 60],
  payment: [20, 60],
  ai: [10, 60],
  // Trip planning spends more tokens per request than the chat does, and a
  // plan is a whole document: eight an hour per IP is generous for a person
  // and tight enough to stop a script. Signed-in users also have the free
  // daily cap in src/lib/plan/quota.ts.
  plan: [8, 3600],
  search: [30, 60],
  // CSP violation reports. A page can emit one report per blocked resource, so
  // this is generous for a real visitor and still caps a page that loops.
  csp: [120, 60],
  // The public read routes (cities, hotels, attractions, restaurants, reviews).
  // These are the pages a signed-out visitor can read, so the limit has to be
  // invisible to a person browsing: 120 requests a minute is roughly sixty page
  // views, and a list page makes one or two of these calls. It is high enough
  // that a family on one carrier IP, or a reader opening tabs, never meets it.
  publicRead: [120, 60],
};

const redis =
  process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN
    ? new Redis({
        url: process.env.UPSTASH_REDIS_REST_URL,
        token: process.env.UPSTASH_REDIS_REST_TOKEN,
      })
    : null;

if (!redis) {
  logger.warn(
    '⚠️ UPSTASH_REDIS_REST_URL/TOKEN not configured — using per-instance in-memory rate limiting only. ' +
      'Configure Redis for effective protection of auth, payment, AI and search endpoints.'
  );
}

const limiters = redis
  ? (Object.fromEntries(
      (Object.keys(TIER_CONFIG) as RateLimitTier[]).map((tier) => {
        const [max, windowSec] = TIER_CONFIG[tier];
        return [
          tier,
          new Ratelimit({
            redis,
            limiter: Ratelimit.slidingWindow(max, `${windowSec} s`),
            prefix: `ratelimit:${tier}`,
          }),
        ];
      })
    ) as Record<RateLimitTier, Ratelimit>)
  : null;

// ---- in-memory fallback -------------------------------------------------
const memoryBuckets = new Map<string, { count: number; resetAt: number }>();
const MEMORY_MAX_KEYS = 5000;

function memoryLimit(identifier: string, max: number, windowSec: number) {
  const now = Date.now();

  if (memoryBuckets.size > MEMORY_MAX_KEYS) {
    for (const [key, bucket] of memoryBuckets) {
      if (bucket.resetAt <= now) {memoryBuckets.delete(key);}
    }
    // Still huge after pruning -> drop everything rather than grow unbounded.
    if (memoryBuckets.size > MEMORY_MAX_KEYS) {memoryBuckets.clear();}
  }

  const existing = memoryBuckets.get(identifier);
  if (!existing || existing.resetAt <= now) {
    const resetAt = now + windowSec * 1000;
    memoryBuckets.set(identifier, { count: 1, resetAt });
    return { success: true, limit: max, remaining: max - 1, reset: resetAt };
  }

  existing.count += 1;
  return {
    success: existing.count <= max,
    limit: max,
    remaining: Math.max(0, max - existing.count),
    reset: existing.resetAt,
  };
}

/**
 * Best-effort client IP. Platform-set headers win over the generic
 * x-forwarded-for, whose first entry is client-controlled on hosts that
 * append to (rather than overwrite) it (Docker/Railway behind a proxy).
 */
export function getClientId(request: Request): string {
  const h = request.headers;
  // Only the platform's own headers are trustworthy, and only on the platform:
  // off Vercel, x-real-ip is whatever the client sent. Off Vercel the last hop
  // of x-forwarded-for is used, because that is the entry our own proxy
  // appended; the first entry is the client's to invent (SEC-M4).
  const onVercel = Boolean(process.env.VERCEL);
  const platformIp = onVercel ? h.get('x-vercel-forwarded-for') || h.get('x-real-ip') : null;
  if (platformIp) {return platformIp.split(',')[0].trim() || 'unknown';}
  const chain = h.get('x-forwarded-for')?.split(',').map((part) => part.trim()).filter(Boolean) ?? [];
  return chain[chain.length - 1] || 'unknown';
}

/**
 * Call at the top of a route handler. Returns a 429 NextResponse to return
 * immediately if the limit was exceeded, or null if the request may proceed.
 *
 *   const limited = await checkRateLimit(request, 'payment');
 *   if (limited) return limited;
 */
export async function checkRateLimit(
  request: Request,
  tier: RateLimitTier,
  /** Overrides the default per-IP key (e.g. a normalised email address). */
  key?: string
): Promise<NextResponse | null> {
  const rawKey = key ?? getClientId(request);
  const identifier = `${tier}:${rawKey}`;
  const [max, windowSec] = TIER_CONFIG[tier];

  let result: { success: boolean; limit: number; remaining: number; reset: number };
  try {
    result = limiters
      ? await limiters[tier].limit(identifier)
      : memoryLimit(identifier, max, windowSec);
  } catch (error) {
    // Redis outage must not take the app down: fall back to memory.
    logger.error('[rate-limit] backend error, using in-memory fallback:', safeError(error));
    result = memoryLimit(identifier, max, windowSec);
  }

  if (!result.success) {
    logger.warn(`🚫 Rate limit exceeded: ${tier}:${hashId(rawKey)}`);
    return NextResponse.json(
      { error: 'Too many requests. Please try again shortly.' },
      {
        status: 429,
        headers: {
          'Retry-After': String(Math.max(1, Math.ceil((result.reset - Date.now()) / 1000))),
          'X-RateLimit-Limit': String(result.limit),
          'X-RateLimit-Remaining': String(result.remaining),
          'X-RateLimit-Reset': String(result.reset),
        },
      }
    );
  }

  return null;
}
