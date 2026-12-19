// @vitest-environment node
//
// The order of the checks in front of POST /api/ai/travel, and what a refused
// request costs the day's AI budget.
//
// The defect these pin down: the route charged the shared daily budget BEFORE
// it validated the body, so ~200 anonymous POSTs with an empty body spent the
// whole day (200,000 output tokens) without a single provider call, and every
// real user then got 429 ai_budget_exhausted until UTC midnight.
//
// The counter is the module-level in-memory one (a test run has no Redis). Each
// test pins the clock to its own UTC day, so it reads its own counter and never
// another test's.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { NextRequest } from 'next/server';

const m = vi.hoisted(() => ({ getSession: vi.fn() }));

vi.mock('@/lib/auth/session', () => ({ getSession: m.getSession }));
vi.mock('@/lib/rate-limit', () => ({ checkRateLimit: vi.fn().mockResolvedValue(null) }));
vi.mock('@/lib/monitoring/sentry', () => ({ captureException: vi.fn(), captureMessage: vi.fn() }));
vi.mock('@/lib/logger', () => ({ logger: { log: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

import { POST } from '@/app/api/ai/travel/route';
import { AI_MAX_OUTPUT_TOKENS, chargeAiBudget } from '@/lib/ai/daily-ceiling';

const url = 'http://localhost/api/ai/travel';

const post = (body?: string) =>
  POST(
    new Request(url, {
      method: 'POST',
      ...(body === undefined ? {} : { body }),
    }) as unknown as NextRequest
  );

/**
 * What the shared counter holds for the pinned day, without the probe's own
 * charge: the counter has no read-only accessor, so reading it costs one
 * charge, which is taken off again here.
 */
const chargedToday = async () =>
  (await chargeAiBudget('travel')).spent - AI_MAX_OUTPUT_TOKENS.travel;

const geminiOk = (text = '{"message":"hello","action":"chat"}') =>
  new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }));

const fetchMock = () => fetch as unknown as ReturnType<typeof vi.fn>;

/** Pin the clock to a UTC day of its own, so this test's counter is its own. */
const pin = (day: number) => vi.setSystemTime(new Date(Date.UTC(2031, 4, day, 12, 0, 0)));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  delete process.env.AI_DAILY_TOKEN_CEILING;
  delete process.env.AI_DAILY_USER_TOKEN_CEILING;
  process.env.GEMINI_API_KEY = 'test-gemini-key';
  m.getSession.mockResolvedValue({ user: { id: 'user-1' } });
  vi.stubGlobal('fetch', vi.fn());
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  delete process.env.AI_DAILY_TOKEN_CEILING;
  delete process.env.AI_DAILY_USER_TOKEN_CEILING;
  delete process.env.GEMINI_API_KEY;
});

describe('nothing is charged before the request is accepted', () => {
  it('300 empty or malformed bodies do not move the day\'s counter at all', async () => {
    pin(1);
    const bodies: (string | undefined)[] = [
      undefined, // no body at all
      '', // empty body
      'not json',
      '{}',
      '[]',
      JSON.stringify({ message: '' }),
      JSON.stringify({ message: '   ' }),
      JSON.stringify({ message: 12345 }),
      JSON.stringify({ message: 'hi', history: [{ role: 'system', content: 'x' }] }),
      JSON.stringify({ message: 'x'.repeat(2001) }),
    ];

    const statuses: number[] = [];
    for (let i = 0; i < 300; i += 1) {
      statuses.push((await post(bodies[i % bodies.length])).status);
    }

    // None of them was charged. On the old code these 300 requests took
    // 300,000 tokens: the day's 200,000 was gone, and from request ~200 on the
    // answer was 429 ai_budget_exhausted instead of 400.
    expect(await chargedToday()).toBe(0);
    // Not one provider call was made for any of them.
    expect(fetchMock()).not.toHaveBeenCalled();
    // And every one of them was refused as invalid input, not as a spent day.
    expect(statuses.every((status) => status === 400)).toBe(true);
  });

  it('one valid request does charge the day, by the route\'s maximum output', async () => {
    pin(2);
    fetchMock().mockResolvedValueOnce(geminiOk());
    const res = await post(JSON.stringify({ message: 'hello', history: [] }));

    expect(res.status).toBe(200);
    expect(await chargedToday()).toBe(AI_MAX_OUTPUT_TOKENS.travel);
  });

  it('a request refused after the charge gives the charge back', async () => {
    pin(3);
    // Every provider fails, so the route answers 503 and produced nothing.
    fetchMock().mockRejectedValue(new Error('network down'));
    const res = await post(JSON.stringify({ message: 'hello', history: [] }));

    expect(res.status).toBe(503);
    expect(await chargedToday()).toBe(0);
  });

  it('a request refused after the charge for a missing key gives it back too', async () => {
    pin(4);
    delete process.env.GEMINI_API_KEY;
    const res = await post(JSON.stringify({ message: 'hello', history: [] }));

    expect(res.status).toBe(500);
    expect(await chargedToday()).toBe(0);
  });
});

describe('who may call it', () => {
  it('refuses a signed-out caller, and charges nothing', async () => {
    pin(5);
    m.getSession.mockResolvedValue(null);
    const res = await post(JSON.stringify({ message: 'hello', history: [] }));

    expect(res.status).toBe(401);
    expect((await res.json()).error).toBe('sign_in_required');
    expect(fetchMock()).not.toHaveBeenCalled();
    expect(await chargedToday()).toBe(0);
  });

  it('refuses a caller whose session lookup throws instead of treating it as signed in', async () => {
    pin(6);
    m.getSession.mockRejectedValue(new Error('session store down'));
    const res = await post(JSON.stringify({ message: 'hello', history: [] }));

    expect(res.status).toBe(401);
    expect(await chargedToday()).toBe(0);
  });

  it('stops one account at its own daily cap, and leaves the shared day for others', async () => {
    pin(7);
    process.env.AI_DAILY_USER_TOKEN_CEILING = String(AI_MAX_OUTPUT_TOKENS.travel * 2);
    fetchMock().mockImplementation(async () => geminiOk());

    expect((await post(JSON.stringify({ message: 'one', history: [] }))).status).toBe(200);
    expect((await post(JSON.stringify({ message: 'two', history: [] }))).status).toBe(200);

    const third = await post(JSON.stringify({ message: 'three', history: [] }));
    expect(third.status).toBe(429);
    expect((await third.json()).error).toBe('ai_user_budget_exhausted');

    // Two requests were served; the refused one gave its shared charge back.
    expect(await chargedToday()).toBe(AI_MAX_OUTPUT_TOKENS.travel * 2);

    // A different person still has the shared day.
    m.getSession.mockResolvedValue({ user: { id: 'user-2' } });
    expect((await post(JSON.stringify({ message: 'four', history: [] }))).status).toBe(200);
  });
});
