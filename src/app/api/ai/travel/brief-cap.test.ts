// @vitest-environment node
//
// The 21-day cap is one number in one place (MAX_TRIP_DAYS), and the chat route
// is one of the places that must enforce it. It used to enforce nothing: the
// route forwarded whatever the model wrote into the brief, and the plan page
// refused it later, in a different file, with its own copy of the number.
//
// Both ends of the cap are checked here against the shared constant, so the
// test moves with the constant instead of pinning a second copy of 21.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import { MAX_TRIP_DAYS, daysBetween } from '@/lib/plan/schema';
import { addDays } from '@/lib/stay';

vi.mock('@/lib/rate-limit', () => ({ checkRateLimit: async () => null }));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), log: vi.fn() } }));
vi.mock('@/lib/monitoring/sentry', () => ({ captureException: vi.fn(), captureMessage: vi.fn() }));
// The route this test drives is signed-in only, and reading the session means
// next-auth and the database. Neither is what this file is about, so it stands
// in one signed-in caller and the cap is tested on its own.
vi.mock('@/lib/auth/session', () => ({ getSession: async () => ({ user: { id: 'user_brief_cap' } }) }));

import { POST } from '@/app/api/ai/travel/route';
import { buildSystemPrompt } from '@/lib/ai/travel-prompt';

const START = '2026-12-20';
/** The last day of a trip that is exactly `days` days long. */
const endOf = (days: number) => addDays(START, days - 1);

let sentPrompt = '';

const ask = (brief: unknown) => {
  const reply = JSON.stringify({ message: 'Here is the trip.', brief, grounded: [], unknown: null });
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body ?? '{}'));
    sentPrompt = body.system_instruction?.parts?.[0]?.text ?? body.messages?.[0]?.content ?? '';
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: reply }] } }] }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  }));
  return POST(
    new NextRequest('http://localhost/api/ai/travel', {
      method: 'POST',
      body: JSON.stringify({ message: 'three weeks in Istanbul', history: [] }),
    })
  );
};

beforeEach(() => {
  process.env.GEMINI_API_KEY = 'test-key';
  process.env.OPENAI_API_KEY = '';
  sentPrompt = '';
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.GEMINI_API_KEY;
});

describe('the shared trip length cap', () => {
  it('keeps a brief that is exactly the cap long', async () => {
    const brief = {
      destination: 'Istanbul',
      startDate: START,
      endDate: endOf(MAX_TRIP_DAYS),
      adults: 2,
      budget: null,
    };
    expect(daysBetween(brief.startDate, brief.endDate)).toBe(MAX_TRIP_DAYS);

    const body = await (await ask(brief)).json();

    expect(body.brief.destination).toBe('Istanbul');
    expect(body.brief.startDate).toBe(START);
    expect(body.brief.endDate).toBe(endOf(MAX_TRIP_DAYS));
  });

  it('refuses the dates of a brief one day over the cap, and keeps the rest', async () => {
    const brief = {
      destination: 'Istanbul',
      startDate: START,
      endDate: endOf(MAX_TRIP_DAYS + 1),
      adults: 2,
      budget: null,
    };
    expect(daysBetween(brief.startDate, brief.endDate)).toBe(MAX_TRIP_DAYS + 1);

    const body = await (await ask(brief)).json();

    // The dates are dropped, not trimmed: the planner then asks for dates
    // rather than showing a plan built on a length nobody chose.
    expect(body.brief.destination).toBe('Istanbul');
    expect(body.brief.startDate).toBeNull();
    expect(body.brief.endDate).toBeNull();
  });

  it('tells the model the same cap the route enforces', async () => {
    await ask({ destination: 'Istanbul', startDate: START, endDate: endOf(MAX_TRIP_DAYS), adults: 1, budget: null });

    expect(sentPrompt).toContain(`${MAX_TRIP_DAYS} days`);
    expect(buildSystemPrompt({ today: '2026-12-19', timezone: 'Africa/Cairo' })).toContain(`${MAX_TRIP_DAYS} days`);
  });

  it('returns the brief under the key the chat page reads', async () => {
    const body = await (await ask({
      destination: 'Istanbul',
      startDate: START,
      endDate: endOf(3),
      adults: 2,
      budget: { amount: 600, currency: 'USD' },
    })).json();

    expect(body.brief).toEqual({
      destination: 'Istanbul',
      startDate: START,
      endDate: endOf(3),
      adults: 2,
      budget: { amount: 600, currency: 'USD' },
    });
    // The old hotel-assistant shape is gone.
    expect(body.searchParams).toBeUndefined();
  });
});
