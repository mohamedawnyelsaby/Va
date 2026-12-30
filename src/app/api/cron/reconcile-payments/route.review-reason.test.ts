// @vitest-environment node
//
// The review marker must say what actually failed. Before this fix every
// failure inside the sweep was recorded as REVIEW_REASON.piUnreachable, so a
// database or finalize error read as "Pi could not be asked" and sent whoever
// looked at it to Pi instead of the database.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { NextRequest } from 'next/server';

const m = vi.hoisted(() => ({
  findMany: vi.fn(),
  updateMany: vi.fn(),
  getPayment: vi.fn(),
  reconcile: vi.fn(),
  flagForReview: vi.fn(),
  piUnreachable: 'Pi could not be asked about this payment',
  reconcileFailed: 'Driving this payment failed (database or finalize error), not Pi',
}));

vi.mock('@/lib/monitoring/sentry', () => ({ captureException: vi.fn() }));
vi.mock('@/lib/logger', () => ({ logger: { log: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock('@/lib/db', () => ({ TX_MAX_WAIT_MS: 10_000, TX_TIMEOUT_MS: 15_000, prisma: { payment: { findMany: m.findMany, updateMany: m.updateMany } } }));
vi.mock('@/lib/pi-network/platform-api', () => ({ getPayment: m.getPayment }));
vi.mock('@/lib/payments/reconcile', () => ({
  reconcilePiPayment: m.reconcile,
  flagPaymentForReview: m.flagForReview,
  STUCK_AFTER_MS: 60 * 60 * 1000,
  REVIEW_REASON: { piUnreachable: m.piUnreachable, reconcileFailed: m.reconcileFailed },
}));

import { GET } from '@/app/api/cron/reconcile-payments/route';

const SECRET = 'test-cron-secret-value';
const call = () =>
  GET(
    new Request('http://localhost/api/cron/reconcile-payments', {
      headers: { authorization: `Bearer ${SECRET}` },
    }) as unknown as NextRequest
  );

const row = (id: string) => ({
  id,
  bookingId: `b_${id}`,
  status: 'approved',
  amount: 5,
  piPaymentId: `pi_${id}`,
  updatedAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
});

beforeEach(() => {
  vi.clearAllMocks();
  process.env.CRON_SECRET = SECRET;
  m.findMany.mockResolvedValue([row('a')]);
  m.updateMany.mockResolvedValue({ count: 1 });
  m.getPayment.mockResolvedValue({ identifier: 'pi_a' });
  m.reconcile.mockRejectedValue(new Error('could not write the payment row'));
});

afterEach(() => {
  delete process.env.CRON_SECRET;
});

describe('the review reason on a failed sweep pass', () => {
  it('blames the reconcile, not Pi, when Pi answered and the reconcile threw', async () => {
    const body = await (await call()).json();

    expect(body.summary).toEqual({ error: 1 });
    expect(m.getPayment).toHaveBeenCalledWith('pi_a');
    expect(m.flagForReview).toHaveBeenCalledWith('a', m.reconcileFailed);
    expect(m.flagForReview).not.toHaveBeenCalledWith('a', m.piUnreachable);
  });

  it('still blames Pi when Pi is the call that failed', async () => {
    m.getPayment.mockRejectedValue(new Error('Pi is down'));
    m.reconcile.mockResolvedValue({ resolved: 'finalized' });

    await call();

    expect(m.reconcile).not.toHaveBeenCalled();
    expect(m.flagForReview).toHaveBeenCalledWith('a', m.piUnreachable);
  });
});
