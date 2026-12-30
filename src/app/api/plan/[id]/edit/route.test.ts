// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { NextRequest } from 'next/server';
import { briefSchema, materializePlan, type ModelPlan } from '@/lib/plan/schema';

const m = vi.hoisted(() => ({
  session: vi.fn(),
  findFirst: vi.fn(),
  // The save is a compare-and-set now (updateMany with planVersion in the
  // WHERE clause), not an unguarded update; the concurrency tests next door
  // cover what happens when no row matches.
  updateMany: vi.fn(),
}));

vi.mock('next-auth', () => ({ getServerSession: m.session }));
vi.mock('@/lib/auth/options', () => ({ authOptions: {} }));
vi.mock('@/lib/db', () => ({ TX_MAX_WAIT_MS: 10_000, TX_TIMEOUT_MS: 15_000, prisma: { trip: { findFirst: m.findFirst, updateMany: m.updateMany } } }));
vi.mock('@/lib/rate-limit', () => ({ checkRateLimit: vi.fn().mockResolvedValue(null) }));
vi.mock('@/lib/monitoring/sentry', () => ({ captureMessage: vi.fn(), captureException: vi.fn() }));
vi.mock('@/lib/logger', () => ({ logger: { warn: vi.fn(), error: vi.fn(), log: vi.fn() } }));

import { POST } from '@/app/api/plan/[id]/edit/route';

const brief = briefSchema.parse({
  destination: 'Istanbul',
  startDate: '2026-12-20',
  endDate: '2026-12-22',
  travellers: 2,
  budget: { amount: 600, unit: 'USD' },
});

const model: ModelPlan = {
  title: 'Three days in Istanbul',
  summary: 'Short and calm.',
  days: [
    { items: [{ kind: 'see', title: 'Hagia Sophia', timeOfDay: 'morning' }] },
    { items: [{ kind: 'see', title: 'Grand Bazaar', timeOfDay: 'afternoon' }] },
    { items: [{ kind: 'eat', title: 'Market lunch', timeOfDay: 'afternoon' }] },
  ],
  checks: ['Visa: confirm with the embassy.'],
};

const plan = materializePlan(brief, model).plan;
const idOf = (title: string): string =>
  plan.days.flatMap((day) => day.items).find((item) => item.title === title)!.id;

const call = (body: unknown) =>
  POST(
    new Request('http://localhost/api/plan/trip-1/edit', {
      method: 'POST',
      body: JSON.stringify(body),
    }) as unknown as NextRequest,
    { params: Promise.resolve({ id: 'trip-1' }) }
  );

beforeEach(() => {
  vi.clearAllMocks();
  m.session.mockResolvedValue({ user: { id: 'u1' } });
  m.findFirst.mockResolvedValue({ id: 'trip-1', plan, planVersion: 4 });
  m.updateMany.mockResolvedValue({ count: 1 });
});

describe('POST /api/plan/:id/edit', () => {
  it('needs a session', async () => {
    m.session.mockResolvedValue(null);
    const res = await call({ op: 'item.remove', itemId: idOf('Hagia Sophia') });
    expect(res.status).toBe(401);
  });

  it('will not touch a trip that belongs to someone else', async () => {
    m.findFirst.mockResolvedValue(null);
    const res = await call({ op: 'item.remove', itemId: idOf('Hagia Sophia') });
    expect(res.status).toBe(404);
    expect(m.updateMany).not.toHaveBeenCalled();
  });

  it('removes one item and saves the plan', async () => {
    const res = await call({ op: 'item.remove', itemId: idOf('Hagia Sophia') });
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.plan.days[0].items).toHaveLength(0);
    expect(body.plan.days[1].items).toHaveLength(1);
    expect(m.updateMany).toHaveBeenCalledTimes(1);
    // The version that was read before the edit is the one it saves against.
    expect(m.updateMany.mock.calls[0][0].where).toEqual({ id: 'trip-1', planVersion: 4 });
  });

  it('refuses a move that would put the same place on a day twice', async () => {
    const res = await call({ op: 'item.move', itemId: idOf('Hagia Sophia'), toDayNumber: 1 });
    expect(res.status).toBe(200); // same day is a no-op, not a conflict
    const clash = await call({ op: 'item.move', itemId: idOf('Hagia Sophia'), toDayNumber: 99 });
    expect(clash.status).toBe(422);
  });

  it('changes the time of day without a model call', async () => {
    const res = await call({ op: 'item.time', itemId: idOf('Grand Bazaar'), timeOfDay: 'morning' });
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.plan.days[1].items[0].timeOfDay).toBe('morning');
  });

  it('rejects an op it does not understand', async () => {
    const res = await call({ op: 'trip.explode' });
    expect(res.status).toBe(422);
    expect((await res.json()).error).toBe('op_invalid');
  });

  it('refuses a stored plan that no longer matches the schema rather than half-rendering it', async () => {
    m.findFirst.mockResolvedValue({ id: 'trip-1', plan: { nonsense: true } });
    const res = await call({ op: 'item.remove', itemId: 'itm_x' });
    expect(res.status).toBe(422);
    expect((await res.json()).error).toBe('invalid_plan');
  });
});
