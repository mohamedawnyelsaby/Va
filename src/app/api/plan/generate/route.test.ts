// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { NextRequest } from 'next/server';
import { briefSchema, materializePlan, type ModelPlan } from '@/lib/plan/schema';
import { forgetAll } from '@/lib/plan/dedupe';

const m = vi.hoisted(() => ({
  session: vi.fn(),
  tripCreate: vi.fn(),
  tripFindMany: vi.fn(),
  aiConfigured: vi.fn(),
  generatePlan: vi.fn(),
}));

vi.mock('next-auth', () => ({ getServerSession: m.session }));
vi.mock('@/lib/auth/options', () => ({ authOptions: {} }));
vi.mock('@/lib/db', () => ({ TX_MAX_WAIT_MS: 10_000, TX_TIMEOUT_MS: 15_000, prisma: { trip: { create: m.tripCreate, findMany: m.tripFindMany } } }));
vi.mock('@/lib/rate-limit', () => ({ checkRateLimit: vi.fn().mockResolvedValue(null) }));
vi.mock('@/lib/monitoring/sentry', () => ({ captureMessage: vi.fn(), captureException: vi.fn() }));
vi.mock('@/lib/logger', () => ({ logger: { warn: vi.fn(), error: vi.fn(), log: vi.fn() } }));
vi.mock('@/lib/plan/generate', () => ({
  aiConfigured: m.aiConfigured,
  generatePlan: m.generatePlan,
  FAILURE_STATUS: { ai_unavailable: 503, ai_timeout: 504, ai_busy: 503, ai_malformed: 502 },
}));

import { POST } from '@/app/api/plan/generate/route';

const brief = {
  destination: 'Istanbul',
  startDate: '2026-12-20',
  endDate: '2026-12-22',
  travellers: 2,
  budget: { amount: 600, unit: 'USD' },
  pace: 'balanced',
  interests: [],
};

const model: ModelPlan = {
  title: 'Three days in Istanbul',
  summary: 'Short and calm.',
  days: [{ items: [{ kind: 'see', title: 'Hagia Sophia', timeOfDay: 'morning' }] }],
  checks: ['Visa: confirm with the embassy.'],
};

const plan = materializePlan(briefSchema.parse(brief), model).plan;

let counter = 0;
const post = (body: unknown) =>
  POST(
    new Request('http://localhost/api/plan/generate', {
      method: 'POST',
      body: JSON.stringify(body),
    }) as unknown as NextRequest
  );

const goodBody = (extra: Record<string, unknown> = {}) => ({
  brief,
  requestId: `req-${(counter += 1)}-abcdef`,
  language: 'English',
  ...extra,
});

beforeEach(() => {
  vi.clearAllMocks();
  forgetAll();
  // Building a plan needs a signed-in account (the route spends the owner's
  // provider key), so the signed-in case is the default here; the signed-out
  // case has its own test below.
  m.session.mockResolvedValue({ user: { id: 'u1' } });
  m.aiConfigured.mockReturnValue(true);
  m.tripCreate.mockResolvedValue({ id: 'trip-1' });
  m.tripFindMany.mockResolvedValue([]);
  m.generatePlan.mockResolvedValue({ ok: true, plan, removed: [] });
});

describe('POST /api/plan/generate', () => {
  it('refuses a brief that does not make sense', async () => {
    const res = await post({ ...goodBody(), brief: { ...brief, endDate: '2026-12-01' } });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe('invalid_brief');
    expect(m.generatePlan).not.toHaveBeenCalled();
  });

  it('says the planner is off instead of pretending to plan', async () => {
    m.aiConfigured.mockReturnValue(false);
    const res = await post(goodBody());
    expect(res.status).toBe(503);
    expect((await res.json()).error).toBe('ai_unavailable');
  });

  it('refuses a signed-out visitor, and builds nothing', async () => {
    m.session.mockResolvedValue(null);
    const res = await post(goodBody());
    const body = await res.json();
    expect(res.status).toBe(401);
    expect(body.error).toBe('sign_in_required');
    expect(body.plan).toBeUndefined();
    expect(m.generatePlan).not.toHaveBeenCalled();
    expect(m.tripCreate).not.toHaveBeenCalled();
  });

  it('saves the plan for a signed-in traveller', async () => {
    m.session.mockResolvedValue({ user: { id: 'u1' } });
    const res = await post(goodBody());
    const body = await res.json();
    expect(body.tripId).toBe('trip-1');
    expect(body.saved).toBe(true);
    expect(m.tripCreate).toHaveBeenCalledTimes(1);
  });

  it('shows the plan even when saving it fails, and does not claim it was saved', async () => {
    m.session.mockResolvedValue({ user: { id: 'u1' } });
    m.tripCreate.mockRejectedValue(new Error('db down'));
    const body = await (await post(goodBody())).json();
    expect(body.plan).toBeTruthy();
    expect(body.saved).toBe(false);
    expect(body.tripId).toBeNull();
  });

  it('names the failure the model gave', async () => {
    m.generatePlan.mockResolvedValue({ ok: false, reason: 'ai_timeout' });
    const res = await post(goodBody());
    expect(res.status).toBe(504);
    expect((await res.json()).error).toBe('ai_timeout');
  });

  it('stops at the free daily allowance and says when it resets', async () => {
    m.session.mockResolvedValue({ user: { id: 'u1' } });
    m.tripFindMany.mockResolvedValue(
      Array.from({ length: 5 }, () => ({ createdAt: new Date() }))
    );
    const res = await post(goodBody());
    expect(res.status).toBe(429);
    const body = await res.json();
    expect(body.error).toBe('rate_limited');
    expect(body.resetAt).toBeTruthy();
    expect(m.generatePlan).not.toHaveBeenCalled();
  });

  it('answers a retry of the same request from the first answer, not the model', async () => {
    const body = goodBody();
    const first = await (await post(body)).json();
    const second = await (await post(body)).json();
    expect(m.generatePlan).toHaveBeenCalledTimes(1);
    expect(second.plan.title).toBe(first.plan.title);
  });
});
