// @vitest-environment node
//
// A function killed at maxDuration never reaches its refund, and the day's AI
// budget is burned with nothing to show for it and nothing to find. The route
// now writes a reservation before the providers are called and a release when it
// gives the budget back, so a killed request leaves a reservation with no
// release: visible, and sweepable (DATA-2).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { NextRequest } from 'next/server';

const m = vi.hoisted(() => ({ getSession: vi.fn(), auditCreate: vi.fn() }));

vi.mock('@/lib/auth/session', () => ({ getSession: m.getSession }));
vi.mock('@/lib/rate-limit', () => ({ checkRateLimit: vi.fn().mockResolvedValue(null) }));
vi.mock('@/lib/monitoring/sentry', () => ({ captureException: vi.fn(), captureMessage: vi.fn() }));
vi.mock('@/lib/logger', () => ({ logger: { log: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock('@/lib/db', () => ({ TX_MAX_WAIT_MS: 10_000, TX_TIMEOUT_MS: 15_000, prisma: { auditLog: { create: m.auditCreate } } }));

import { POST } from '@/app/api/ai/travel/route';

const ask = () =>
  POST(
    new Request('http://localhost/api/ai/travel', {
      method: 'POST',
      body: JSON.stringify({ message: 'hello', history: [] }),
    }) as unknown as NextRequest
  );

const geminiOk = () =>
  new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"message":"hi","action":"chat"}' }] } }] }));
const timeout = () => Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' });

const actions = () => m.auditCreate.mock.calls.map((c) => c[0].data.action);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(Date.UTC(2031, 6, 2, 12, 0, 0)));
  process.env.GEMINI_API_KEY = 'test-gemini-key';
  m.getSession.mockResolvedValue({ user: { id: 'user-1' } });
  m.auditCreate.mockReset();
  m.auditCreate.mockResolvedValue({ id: 'audit-1' });
  vi.stubGlobal('fetch', vi.fn());
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  delete process.env.GEMINI_API_KEY;
});

describe('a reservation is written before the call and released after a refusal', () => {
  it('reserves before the provider call and releases when the budget goes back', async () => {
    (fetch as unknown as ReturnType<typeof vi.fn>).mockRejectedValue(timeout());

    const res = await ask();

    expect(res.status).toBe(503);
    expect(actions()).toEqual(['ai_budget_reserved', 'ai_budget_released']);

    const reserved = m.auditCreate.mock.calls[0][0].data;
    const released = m.auditCreate.mock.calls[1][0].data;
    expect(reserved.entityType).toBe('ai');
    expect(reserved.entityId).toMatch(/^travel:user-1:/);
    // Same entity for both halves, so a sweep can pair them.
    expect(released.entityId).toBe(reserved.entityId);
    // The reservation is written before anything is spent.
    expect(m.auditCreate.mock.invocationCallOrder[0]).toBeLessThan(
      (fetch as unknown as ReturnType<typeof vi.fn>).mock.invocationCallOrder[0]
    );
    expect(JSON.parse(reserved.changes)).toHaveProperty('cost');
    expect(JSON.parse(reserved.changes)).toHaveProperty('at');
  });

  it('an answer that is kept leaves the reservation in place, unreleased', async () => {
    (fetch as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(geminiOk());

    const res = await ask();

    expect(res.status).toBe(200);
    expect(actions()).toEqual(['ai_budget_reserved']);
  });

  it('a failed reservation write never fails the request', async () => {
    m.auditCreate.mockRejectedValue(new Error('audit table is down'));
    (fetch as unknown as ReturnType<typeof vi.fn>).mockResolvedValue(geminiOk());

    const res = await ask();

    expect(res.status).toBe(200);
  });
});
