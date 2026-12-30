// @vitest-environment node
//
// The order of the checks in front of POST /api/plan/generate, who may call it,
// and what a refused request costs the day's AI budget.
//
// The defects these pin down:
//  - the route charged the shared daily budget BEFORE it validated the body and
//    BEFORE it looked at the caller, so ~67 anonymous POSTs with an empty body
//    spent the whole shared day (200,000 output tokens) without one provider
//    call, and every real traveller then got 429 until UTC midnight;
//  - the recall cache was read after the charge, so a plan already built was
//    billed 3000 tokens a second time;
//  - nobody had to sign in, although a plan spends the owner's provider key.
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
import { planWords } from '@/components/plan/words';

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

const post = (payload?: string) =>
  POST(
    new Request(url, {
      method: 'POST',
      ...(payload === undefined ? {} : { body: payload }),
    }) as unknown as NextRequest
  );

/**
 * What the shared counter holds for the pinned day. The counter has no
 * read-only accessor, so reading it costs one charge; the charge is given back
 * before returning, so this can be called as often as a test needs.
 */
const chargedToday = async () => {
  const probe = await chargeAiBudget('plan');
  await refundAiBudget('plan');
  return probe.spent - AI_MAX_OUTPUT_TOKENS.plan;
};

const planOk = { ok: true, plan: { title: 'Three days in Istanbul' }, removed: [] };

/** Pin the clock to a UTC day of its own, so this test's counter is its own. */
const pin = (day: number) => vi.setSystemTime(new Date(Date.UTC(2031, 4, day, 12, 0, 0)));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  delete process.env.AI_DAILY_TOKEN_CEILING;
  delete process.env.AI_DAILY_USER_TOKEN_CEILING;
  m.getSession.mockResolvedValue({ user: { id: 'user-1' } });
  m.aiConfigured.mockReturnValue(true);
  m.generatePlan.mockResolvedValue(planOk);
  m.findMany.mockResolvedValue([]);
  m.create.mockResolvedValue({ id: 'trip-1' });
});

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
  delete process.env.AI_DAILY_TOKEN_CEILING;
  delete process.env.AI_DAILY_USER_TOKEN_CEILING;
});

describe('nothing is charged before the request is accepted', () => {
  it('300 empty or malformed bodies do not move the day\'s counter at all', async () => {
    pin(1);
    // Signed out on purpose: the parse comes before the sign-in check, so an
    // anonymous flood of empty bodies costs nothing and never reaches a provider.
    m.getSession.mockResolvedValue(null);
    const bodies: (string | undefined)[] = [
      undefined, // no body at all
      '', // empty body
      'not json',
      '{}',
      '[]',
      JSON.stringify({ requestId: 'abcdef' }),
      JSON.stringify({ brief }),
      JSON.stringify({ brief: { ...brief, destination: 'I' }, requestId: 'abcdef' }),
      JSON.stringify({ brief: { ...brief, endDate: '2031-04-01' }, requestId: 'abcdef' }),
      JSON.stringify({ brief, requestId: 'x' }),
    ];

    const statuses: number[] = [];
    for (let i = 0; i < 300; i += 1) {
      statuses.push((await post(bodies[i % bodies.length])).status);
    }

    // None of them was charged. On the old code these 300 requests took
    // 900,000 tokens: the day's 200,000 was gone after ~67 of them.
    expect(await chargedToday()).toBe(0);
    // Not one provider call, and not one database read, for any of them.
    expect(m.generatePlan).not.toHaveBeenCalled();
    expect(m.findMany).not.toHaveBeenCalled();
    // And every one of them was refused as invalid input, not as a spent day
    // and not as a missing session.
    expect(statuses.every((status) => status === 400)).toBe(true);
  });

  it('one valid plan does charge the day, by the route\'s maximum output', async () => {
    pin(2);
    const res = await post(body('req-charge-0001'));

    expect(res.status).toBe(200);
    expect(await chargedToday()).toBe(AI_MAX_OUTPUT_TOKENS.plan);
  });

  it('a plan that is already built is handed back without a second charge', async () => {
    pin(3);
    const requestId = 'req-cache-0001';

    expect((await post(body(requestId))).status).toBe(200);
    expect(await chargedToday()).toBe(AI_MAX_OUTPUT_TOKENS.plan);

    // The retry the browser sends when it gave up waiting: same brief, same
    // requestId. It used to be billed 3000 tokens for a plan it did not build.
    expect((await post(body(requestId))).status).toBe(200);
    expect(m.generatePlan).toHaveBeenCalledTimes(1);
    expect(await chargedToday()).toBe(AI_MAX_OUTPUT_TOKENS.plan);
  });

  it('the free plan of the day is refused before anything is charged', async () => {
    pin(4);
    const recent = Array.from({ length: 5 }, () => ({ createdAt: new Date(Date.now() - 60_000) }));
    m.findMany.mockResolvedValue(recent);

    const res = await post(body('req-quota-0001'));

    expect(res.status).toBe(429);
    expect((await res.json()).error).toBe('rate_limited');
    expect(await chargedToday()).toBe(0);
    expect(m.generatePlan).not.toHaveBeenCalled();
  });
});

describe('who may call it', () => {
  it('refuses a signed-out caller, and charges nothing', async () => {
    pin(5);
    m.getSession.mockResolvedValue(null);

    const res = await post(body('req-guest-0001'));
    const data = await res.json();

    expect(res.status).toBe(401);
    expect(data.error).toBe('sign_in_required');
    expect(data.message).toBe('Sign in with Pi to build a plan.');
    expect(m.generatePlan).not.toHaveBeenCalled();
    expect(m.findMany).not.toHaveBeenCalled();
    expect(await chargedToday()).toBe(0);
  });

  it('refuses a caller whose session lookup throws instead of treating it as signed in', async () => {
    pin(6);
    m.getSession.mockRejectedValue(new Error('session store down'));

    const res = await post(body('req-guest-0002'));

    expect(res.status).toBe(401);
    expect(await chargedToday()).toBe(0);
  });

  it('says the same thing in the traveller\'s language on the plan page', () => {
    // The route answers in English for API clients; the page says it in the
    // language of the page, and both carry the sign-in link.
    expect(planWords('en').signInRequired).toBe('Sign in with Pi to build a plan.');
    expect(planWords('ar').signInRequired).toBe('سجّل الدخول عبر Pi لبناء خطة.');
    expect(planWords('en').signIn.length).toBeGreaterThan(0);
    expect(planWords('ar').signIn.length).toBeGreaterThan(0);
  });
});

describe('every refusal after the charge gives it back', () => {
  it.each([
    ['ai_unavailable', 503],
    ['ai_busy', 503],
    ['ai_malformed', 502],
    ['ai_timeout', 504],
  ])('a %s from the generator refunds the day and the person', async (reason, status) => {
    pin(7);
    m.generatePlan.mockResolvedValue({ ok: false, reason });

    const res = await post(body(`req-fail-${reason}`));

    expect(res.status).toBe(status);
    expect((await res.json()).error).toBe(reason);
    expect(await chargedToday()).toBe(0);
  });

  it('a generator that throws refunds too, and still fails loudly', async () => {
    pin(8);
    m.generatePlan.mockRejectedValue(new Error('boom'));

    await expect(post(body('req-throw-0001'))).rejects.toThrow('boom');

    expect(await chargedToday()).toBe(0);
  });

  it('the shared budget being spent refunds the charge it just took', async () => {
    pin(9);
    process.env.AI_DAILY_TOKEN_CEILING = String(AI_MAX_OUTPUT_TOKENS.plan);

    expect((await post(body('req-shared-0001'))).status).toBe(200);
    const second = await post(body('req-shared-0002'));

    expect(second.status).toBe(429);
    expect((await second.json()).error).toBe('ai_budget_exhausted');
    // Only the plan that was built is on the counter.
    expect(await chargedToday()).toBe(AI_MAX_OUTPUT_TOKENS.plan);
    expect(m.generatePlan).toHaveBeenCalledTimes(1);
  });

  it('a missing provider key costs nothing, because nothing was charged', async () => {
    pin(10);
    m.aiConfigured.mockReturnValue(false);

    const res = await post(body('req-nokey-0001'));

    expect(res.status).toBe(503);
    expect((await res.json()).error).toBe('ai_unavailable');
    expect(await chargedToday()).toBe(0);
  });
});

describe('the per-person ceiling', () => {
  it('stops one account at its own daily cap, gives the refused charge back, and leaves the shared day for others', async () => {
    pin(11);
    process.env.AI_DAILY_USER_TOKEN_CEILING = String(AI_MAX_OUTPUT_TOKENS.plan * 2);

    expect((await post(body('req-user-0001'))).status).toBe(200);
    expect((await post(body('req-user-0002'))).status).toBe(200);

    const third = await post(body('req-user-0003'));
    expect(third.status).toBe(429);
    expect((await third.json()).error).toBe('ai_user_budget_exhausted');

    // Two plans were built and paid for; the refused one gave both charges back.
    expect(await chargedToday()).toBe(AI_MAX_OUTPUT_TOKENS.plan * 2);

    // A different person still has the shared day.
    m.getSession.mockResolvedValue({ user: { id: 'user-2' } });
    expect((await post(body('req-user-0004'))).status).toBe(200);
    expect(await chargedToday()).toBe(AI_MAX_OUTPUT_TOKENS.plan * 3);
  });
});
