// @vitest-environment node
//
// Who owns an entry in the plan recall cache.
//
// The defect these pin down: the cache in src/lib/plan/dedupe.ts was keyed by
// the client's requestId alone. Every caller is now a signed-in account and
// every cached payload carries a tripId, so a second account sending the same
// client-generated requestId inside the ten-minute TTL was handed the first
// account's plan AND the first account's tripId, without a provider call and
// without a charge.
//
// The counter is the module-level in-memory one (a test run has no Redis). Each
// test pins the clock to its own UTC day, so it reads its own counter and never
// another test's.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { NextRequest } from 'next/server';

const m = vi.hoisted(() => ({
  getSession: vi.fn(),
  generatePlan: vi.fn(),
  aiConfigured: vi.fn(),
  findMany: vi.fn(),
  create: vi.fn(),
}));

vi.mock('@/lib/auth/session', () => ({ getSession: m.getSession }));
vi.mock('@/lib/rate-limit', () => ({ checkRateLimit: vi.fn().mockResolvedValue(null) }));
vi.mock('@/lib/monitoring/sentry', () => ({ captureMessage: vi.fn() }));
vi.mock('@/lib/logger', () => ({ logger: { log: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock('@/lib/db', () => ({ TX_MAX_WAIT_MS: 10_000, TX_TIMEOUT_MS: 15_000, prisma: { trip: { findMany: m.findMany, create: m.create } } }));
vi.mock('@/lib/plan/generate', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/plan/generate')>();
  return { ...actual, generatePlan: m.generatePlan, aiConfigured: m.aiConfigured };
});

import { POST } from '@/app/api/plan/generate/route';
import { AI_MAX_OUTPUT_TOKENS, chargeAiBudget, refundAiBudget } from '@/lib/ai/daily-ceiling';

const url = 'http://localhost/api/plan/generate';

const brief = {
  destination: 'Istanbul',
  startDate: '2031-05-01',
  endDate: '2031-05-03',
  travellers: 2,
  budget: null,
  pace: 'balanced',
  interests: [] as string[],
};

const body = (requestId: string) =>
  JSON.stringify({ requestId, language: 'English', timezone: 'UTC', brief });

const post = (payload: string) =>
  POST(
    new Request(url, { method: 'POST', body: payload }) as unknown as NextRequest
  );

/** What the shared counter holds for the pinned day. Costs one charge, given back. */
const chargedToday = async () => {
  const probe = await chargeAiBudget('plan');
  await refundAiBudget('plan');
  return probe.spent - AI_MAX_OUTPUT_TOKENS.plan;
};

/** Pin the clock to a UTC day of its own, so this test's counter is its own. */
const pin = (day: number) => vi.setSystemTime(new Date(Date.UTC(2031, 4, day, 12, 0, 0)));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  delete process.env.AI_DAILY_TOKEN_CEILING;
  delete process.env.AI_DAILY_USER_TOKEN_CEILING;
  m.getSession.mockResolvedValue({ user: { id: 'user-1' } });
  m.aiConfigured.mockReturnValue(true);
  m.findMany.mockResolvedValue([]);
  // Each account gets its own trip, so a leaked payload is visible as the
  // wrong tripId rather than as a plausible one.
  m.create.mockImplementation(async ({ data }: { data: { userId: string } }) => ({
    id: `trip-${data.userId}`,
  }));
  // Each provider call answers differently, so a cache hit is visible as the
  // previous account's plan.
  let call = 0;
  m.generatePlan.mockImplementation(async () => {
    call += 1;
    return { ok: true, plan: { title: `plan-${call}` }, removed: [] };
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
  delete process.env.AI_DAILY_TOKEN_CEILING;
  delete process.env.AI_DAILY_USER_TOKEN_CEILING;
});

describe('the recall cache belongs to one account', () => {
  it('does not hand a second account the plan or the tripId the first account built for the same requestId, and still serves the first account its own retry for free', async () => {
    pin(12);
    const requestId = 'req-shared-id-0001';

    // user-1 builds the plan and pays for it.
    m.getSession.mockResolvedValue({ user: { id: 'user-1' } });
    const first = await post(body(requestId));
    const firstBody = await first.json();
    expect(first.status).toBe(200);
    expect(firstBody.tripId).toBe('trip-user-1');
    expect(firstBody.plan.title).toBe('plan-1');
    expect(m.generatePlan).toHaveBeenCalledTimes(1);
    expect(await chargedToday()).toBe(AI_MAX_OUTPUT_TOKENS.plan);

    // user-2 sends the same client-generated requestId inside the TTL. On the
    // old code this returned user-1's plan and tripId, uncharged: the second
    // account was shown a trip that belongs to someone else.
    m.getSession.mockResolvedValue({ user: { id: 'user-2' } });
    const second = await post(body(requestId));
    const secondBody = await second.json();

    expect(second.status).toBe(200);
    expect(secondBody.tripId).toBe('trip-user-2');
    expect(secondBody.plan.title).toBe('plan-2');
    // user-2's own plan was built and charged.
    expect(m.generatePlan).toHaveBeenCalledTimes(2);
    expect(await chargedToday()).toBe(AI_MAX_OUTPUT_TOKENS.plan * 2);

    // user-1's own retry of the same brief is still served from the cache: no
    // third provider call, no third charge, and its own tripId back.
    m.getSession.mockResolvedValue({ user: { id: 'user-1' } });
    const retry = await post(body(requestId));
    const retryBody = await retry.json();

    expect(retry.status).toBe(200);
    expect(retryBody.tripId).toBe('trip-user-1');
    expect(retryBody.plan.title).toBe('plan-1');
    expect(m.generatePlan).toHaveBeenCalledTimes(2);
    expect(await chargedToday()).toBe(AI_MAX_OUTPUT_TOKENS.plan * 2);
  });
});
