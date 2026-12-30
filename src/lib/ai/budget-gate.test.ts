// @vitest-environment node
//
// Both AI endpoints must be behind the same daily ceiling, must refuse before
// spending anything, and must say what happened instead of reading like an
// outage.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { NextRequest } from 'next/server';

const m = vi.hoisted(() => ({
  generatePlan: vi.fn(),
  tripCreate: vi.fn(),
  tripFindMany: vi.fn(),
}));

vi.mock('@/lib/rate-limit', () => ({ checkRateLimit: vi.fn().mockResolvedValue(null) }));
vi.mock('@/lib/monitoring/sentry', () => ({ captureException: vi.fn(), captureMessage: vi.fn() }));
vi.mock('@/lib/logger', () => ({ logger: { log: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
// Both routes resolve the caller through getSession(). /api/ai/travel requires
// a signed-in user now, so these tests sign one in.
vi.mock('@/lib/auth/session', () => ({
  getSession: vi.fn().mockResolvedValue({ user: { id: 'budget-user' } }),
}));
vi.mock('@/lib/db', () => ({
  TX_MAX_WAIT_MS: 10_000, TX_TIMEOUT_MS: 15_000, prisma: { trip: { create: m.tripCreate, findMany: m.tripFindMany } },
}));
vi.mock('@/lib/plan/generate', () => ({
  aiConfigured: () => true,
  generatePlan: m.generatePlan,
  FAILURE_STATUS: { ai_unavailable: 503, ai_timeout: 504, ai_busy: 503, ai_malformed: 502 },
}));

import { POST as planPost } from '@/app/api/plan/generate/route';
import { POST as travelPost } from '@/app/api/ai/travel/route';

const brief = {
  destination: 'Istanbul',
  startDate: '2026-12-20',
  endDate: '2026-12-22',
  travellers: 2,
  budget: null,
  pace: 'balanced',
  interests: [],
};

const planDocument = {
  title: 'Three days in Istanbul',
  summary: 'Short and calm.',
  days: [{ items: [{ kind: 'see', title: 'Hagia Sophia', timeOfDay: 'morning' }] }],
  checks: ['Visa: confirm with the embassy.'],
};

let counter = 0;
const askPlan = () =>
  planPost(
    new Request('http://localhost/api/plan/generate', {
      method: 'POST',
      body: JSON.stringify({
        brief,
        requestId: `budget-${(counter += 1)}-abcdef`,
        language: 'English',
      }),
    }) as unknown as NextRequest
  );

const askChat = () =>
  travelPost(
    new Request('http://localhost/api/ai/travel', {
      method: 'POST',
      body: JSON.stringify({ message: 'Where should I go in December?' }),
    }) as unknown as NextRequest
  );

let fetchSpy: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.clearAllMocks();
  // One plan's worth of budget for the whole day.
  process.env.AI_DAILY_TOKEN_CEILING = '3000';
  process.env.GEMINI_API_KEY = 'test-key';
  m.tripCreate.mockResolvedValue({ id: 'trip-1' });
  m.tripFindMany.mockResolvedValue([]);
  m.generatePlan.mockResolvedValue({ ok: true, plan: planDocument, removed: [] });
  fetchSpy = vi.fn();
  vi.stubGlobal('fetch', fetchSpy);
});

afterEach(() => {
  delete process.env.AI_DAILY_TOKEN_CEILING;
  delete process.env.GEMINI_API_KEY;
  vi.unstubAllGlobals();
});

describe('the daily AI ceiling in front of both endpoints', () => {
  it('lets the day be spent once, then refuses both endpoints and says why', async () => {
    // The first plan fits in the day's budget.
    expect((await askPlan()).status).toBe(200);
    expect(m.generatePlan).toHaveBeenCalledTimes(1);

    // The second one is refused before any provider work.
    const second = await askPlan();
    expect(second.status).toBe(429);
    const body = await second.json();
    expect(body.error).toBe('ai_budget_exhausted');
    expect(body.limit).toBe(3000);
    expect(body.resetAt).toMatch(/T00:00:00\.000Z$/);
    expect(body.message).toContain('3000 output tokens');
    expect(body.message).toContain('not an outage');
    expect(m.generatePlan).toHaveBeenCalledTimes(1);

    // The chat endpoint shares the same counter, so it is refused too, and it
    // never reached the provider.
    const chat = await askChat();
    expect(chat.status).toBe(429);
    expect((await chat.json()).error).toBe('ai_budget_exhausted');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('tells the caller when it may try again', async () => {
    await askPlan();
    const refused = await askPlan();
    const retryAfter = Number(refused.headers.get('Retry-After'));
    expect(Number.isFinite(retryAfter)).toBe(true);
    expect(retryAfter).toBeGreaterThan(0);
    expect(retryAfter).toBeLessThanOrEqual(24 * 60 * 60);
  });
});
