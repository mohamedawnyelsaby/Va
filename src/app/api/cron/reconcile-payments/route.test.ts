// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { NextRequest } from 'next/server';

const m = vi.hoisted(() => ({
  findMany: vi.fn(),
  updateMany: vi.fn(),
  getPayment: vi.fn(),
  reconcile: vi.fn(),
  flagForReview: vi.fn(),
}));

vi.mock('@/lib/monitoring/sentry', () => ({ captureException: vi.fn() }));
vi.mock('@/lib/db', () => ({ TX_MAX_WAIT_MS: 10_000, TX_TIMEOUT_MS: 15_000, prisma: { payment: { findMany: m.findMany, updateMany: m.updateMany } } }));
vi.mock('@/lib/pi-network/platform-api', () => ({ getPayment: m.getPayment }));
vi.mock('@/lib/payments/reconcile', () => ({
  reconcilePiPayment: m.reconcile,
  flagPaymentForReview: m.flagForReview,
  STUCK_AFTER_MS: 60 * 60 * 1000,
  REVIEW_REASON: { piUnreachable: 'Pi could not be asked about this payment' },
}));

import { GET } from '@/app/api/cron/reconcile-payments/route';

const SECRET = 'test-cron-secret-value';
const call = (auth?: string) =>
  GET(
    new Request('http://localhost/api/cron/reconcile-payments', {
      headers: auth ? { authorization: auth } : {},
    }) as unknown as NextRequest
  );

const row = (id: string) => ({
  id,
  bookingId: `b_${id}`,
  status: 'approved',
  amount: 5,
  piPaymentId: `pi_${id}`,
  updatedAt: new Date(),
});

beforeEach(() => {
  vi.clearAllMocks();
  process.env.CRON_SECRET = SECRET;
  m.findMany.mockResolvedValue([]);
  m.updateMany.mockResolvedValue({ count: 1 });
  m.getPayment.mockResolvedValue({ identifier: 'x' });
  m.reconcile.mockResolvedValue({ resolved: 'finalized' });
});
afterEach(() => {
  delete process.env.CRON_SECRET;
});

describe('GET /api/cron/reconcile-payments — auth', () => {
  it('is closed (503) when CRON_SECRET is not configured, even with a header', async () => {
    delete process.env.CRON_SECRET;
    expect((await call('Bearer anything')).status).toBe(503);
    expect(m.findMany).not.toHaveBeenCalled();
  });

  it('rejects a missing or wrong secret with 401 and does no work', async () => {
    expect((await call()).status).toBe(401);
    expect((await call('Bearer wrong-secret-value-xx')).status).toBe(401);
    expect((await call(`Bearer ${SECRET}x`)).status).toBe(401);
    expect(m.findMany).not.toHaveBeenCalled();
  });

  it('accepts the exact Vercel cron header', async () => {
    expect((await call(`Bearer ${SECRET}`)).status).toBe(200);
  });
});

describe('GET /api/cron/reconcile-payments — sweep', () => {
  it('only selects stale, linked, unclaimed payments (bounded batch, no upper age bound)', async () => {
    await call(`Bearer ${SECRET}`);
    const q = m.findMany.mock.calls[0][0];
    // `created` is in the list as of DATA-4: a payment Pi took but nobody
    // completed was invisible to this sweep.
    expect(q.where.status).toEqual({ in: ['pending', 'created', 'approved'] });
    expect(q.where.piPaymentId).toEqual({ not: null });
    expect(q.where.createdAt.lt).toBeInstanceOf(Date);
    // No maximum age: an old payment used to be dropped silently, and Pi
    // allows one open payment per user, so that user could not pay again.
    expect(q.where.createdAt.gt).toBeUndefined();
    // Claimed rows (fresh updatedAt) are skipped, and the queue is ordered by
    // the claim marker so a failing row rotates to the back.
    expect(q.where.updatedAt.lt).toBeInstanceOf(Date);
    expect(q.orderBy).toEqual({ updatedAt: 'asc' });
    expect(q.select.updatedAt).toBe(true);
    expect(q.take).toBe(25);
  });

  it('claims each payment before touching it', async () => {
    m.findMany.mockResolvedValue([row('a')]);
    await call(`Bearer ${SECRET}`);
    const claim = m.updateMany.mock.calls[0][0];
    expect(claim.where.id).toBe('a');
    expect(claim.where.updatedAt.lt).toBeInstanceOf(Date);
    expect(claim.data.updatedAt).toBeInstanceOf(Date);
    expect(m.getPayment).toHaveBeenCalledWith('pi_a');
  });

  it('skips a payment another run has already claimed', async () => {
    m.findMany.mockResolvedValue([row('a'), row('b')]);
    m.updateMany.mockResolvedValueOnce({ count: 0 }).mockResolvedValueOnce({ count: 1 });
    const body = await (await call(`Bearer ${SECRET}`)).json();
    expect(m.getPayment).toHaveBeenCalledTimes(1);
    expect(m.getPayment).toHaveBeenCalledWith('pi_b');
    expect(body.checked).toBe(1);
  });

  it('keeps draining batches until the backlog is empty', async () => {
    const full = Array.from({ length: 25 }, (_, i) => row(`a${i}`));
    m.findMany.mockResolvedValueOnce(full).mockResolvedValueOnce([row('z')]);
    const body = await (await call(`Bearer ${SECRET}`)).json();
    expect(m.findMany).toHaveBeenCalledTimes(2);
    expect(body.checked).toBe(26);
  });

  it('reconciles each payment and returns a summary', async () => {
    m.findMany.mockResolvedValue([row('a'), row('b'), row('c')]);
    m.reconcile
      .mockResolvedValueOnce({ resolved: 'finalized' })
      .mockResolvedValueOnce({ resolved: 'cancelled' })
      .mockResolvedValueOnce({ resolved: 'finalized' });
    const body = await (await call(`Bearer ${SECRET}`)).json();
    expect(body).toEqual({ checked: 3, summary: { finalized: 2, cancelled: 1 } });
    expect(m.reconcile.mock.calls[0][0]).toMatchObject({ piPaymentId: 'pi_a', source: 'reconcile' });
  });

  it('one failing payment does not stop the rest', async () => {
    m.findMany.mockResolvedValue([row('a'), row('b')]);
    m.getPayment.mockRejectedValueOnce(new Error('Pi down')).mockResolvedValueOnce({ identifier: 'b' });
    const body = await (await call(`Bearer ${SECRET}`)).json();
    expect(body.summary).toEqual({ error: 1, finalized: 1 });
    expect(m.reconcile).toHaveBeenCalledTimes(1);
  });

  it('flags a payment Pi cannot be asked about once it is past the grace period', async () => {
    m.findMany.mockResolvedValue([
      { ...row('a'), updatedAt: new Date(Date.now() - 2 * 60 * 60 * 1000) },
    ]);
    m.getPayment.mockRejectedValue(new Error('Pi down'));
    await call(`Bearer ${SECRET}`);
    expect(m.flagForReview).toHaveBeenCalledWith('a', 'Pi could not be asked about this payment');
  });

  it('does not flag a payment that is still inside the grace period', async () => {
    m.findMany.mockResolvedValue([row('a')]);
    m.getPayment.mockRejectedValue(new Error('Pi down'));
    await call(`Bearer ${SECRET}`);
    expect(m.flagForReview).not.toHaveBeenCalled();
  });
});

describe('the sweep sees a payment in created', () => {
  it('the sweep sees a payment in created', async () => {
    m.findMany.mockResolvedValue([row('a')]);

    const res = await call(`Bearer ${SECRET}`);

    expect(res.status).toBe(200);
    // Selected...
    expect(m.findMany.mock.calls[0][0].where.status.in).toContain('created');
    // ...and claimable, or the row would be selected and then never claimed.
    expect(m.updateMany.mock.calls[0][0].where.status.in).toContain('created');
  });
});
