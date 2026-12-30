// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';

const m = vi.hoisted(() => ({
  paymentFindUnique: vi.fn(),
  paymentUpdate: vi.fn(),
  executeRaw: vi.fn(),
  bookingUpdateMany: vi.fn(),
  bookingFindUnique: vi.fn(),
  cancelPayment: vi.fn(),
  completePayment: vi.fn(),
  getPayment: vi.fn(),
  finalize: vi.fn(),
  tx: {
    // transitionPayment reads the row before it writes it when more than one
    // starting status is allowed (PAY-13), and the stale sweep now allows three.
    payment: { updateMany: vi.fn(), findUnique: vi.fn() },
    paymentEvent: { create: vi.fn() },
  },
}));

vi.mock('@/lib/db', () => ({
  TX_MAX_WAIT_MS: 10_000, TX_TIMEOUT_MS: 15_000, prisma: {
    $transaction: (fn: (t: typeof m.tx) => unknown) => fn(m.tx),
    payment: { findUnique: m.paymentFindUnique, update: m.paymentUpdate },
    $executeRaw: m.executeRaw,
    booking: { updateMany: m.bookingUpdateMany, findUnique: m.bookingFindUnique },
  },
}));
vi.mock('@/lib/logger', () => ({ logger: { log: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock('@/lib/monitoring/sentry', () => ({ captureException: vi.fn() }));
vi.mock('@/lib/pi-network/platform-api', () => ({
  cancelPayment: m.cancelPayment,
  completePayment: m.completePayment,
  getPayment: m.getPayment,
}));
vi.mock('@/lib/payments/finalize', () => ({ finalizePayment: m.finalize }));
// The sweep tells the traveller its booking was released (PAY-5); the notice is
// queued after the response in production and runs inline here.
vi.mock('@/lib/email/notifications', () => ({ sendBookingCancellation: vi.fn() }));
vi.mock('@/lib/after-response', () => ({
  runAfterResponse: async (_label: string, task: () => Promise<unknown>) => {
    await task();
  },
}));

import { reconcilePiPayment, REVIEW_REASON } from '@/lib/payments/reconcile';

const HOUR = 60 * 60 * 1000;

const payment = (over: Record<string, unknown> = {}) => ({
  id: 'pay1',
  bookingId: 'b1',
  status: 'approved',
  amount: 31.4,
  piPaymentId: 'pi_1',
  updatedAt: new Date(Date.now() - 2 * HOUR),
  ...over,
});

const piPayment = (over: Record<string, unknown> = {}) => ({
  identifier: 'pi_1',
  user_uid: 'uid1',
  amount: 31.4,
  memo: 'Va Travel',
  metadata: { paymentId: 'pay1' },
  from_address: 'from',
  to_address: 'to',
  direction: 'user_to_app',
  network: 'Pi Network',
  status: {
    developer_approved: true,
    transaction_verified: false,
    developer_completed: false,
    cancelled: false,
    user_cancelled: false,
  },
  created_at: new Date().toISOString(),
  ...over,
});

const run = (p = payment(), pi = piPayment()) =>
  reconcilePiPayment({
    payment: p as never,
    piPayment: pi as never,
    piPaymentId: 'pi_1',
    requestId: 'r1',
    source: 'reconcile',
  });

/** The reason recorded by the atomic metadata merge (flagPaymentForReview). */
const flaggedReason = () => {
  const call = m.executeRaw.mock.calls.at(-1);
  if (!call) {return undefined;}
  const payload = JSON.parse((call as unknown[])[1] as string);
  return payload.needsReview?.reason;
};

beforeEach(() => {
  vi.clearAllMocks();
  m.cancelPayment.mockResolvedValue(undefined);
  m.paymentFindUnique.mockResolvedValue({ metadata: {} });
  m.paymentUpdate.mockResolvedValue({});
  m.executeRaw.mockResolvedValue(1);
  m.bookingUpdateMany.mockResolvedValue({ count: 1 });
  m.bookingFindUnique.mockResolvedValue({
    bookingCode: 'C1',
    user: { email: 'guest@example.test', name: 'Guest' },
  });
  m.tx.payment.updateMany.mockResolvedValue({ count: 1 });
  m.tx.payment.findUnique.mockResolvedValue({ status: 'approved' });
  m.tx.paymentEvent.create.mockResolvedValue({});
});

describe('reconcilePiPayment — an approved payment with no transaction', () => {
  it('closes it on Pi and locally once it has been blocked for an hour', async () => {
    const result = await run();
    expect(result).toEqual({ resolved: 'cancelled_stale', paymentId: 'pay1' });
    expect(m.cancelPayment).toHaveBeenCalledWith('pi_1');
    expect(m.tx.payment.updateMany.mock.calls[0][0].data.status).toBe('cancelled');
    expect(m.bookingUpdateMany).toHaveBeenCalledWith({
      where: { id: 'b1', paymentStatus: { not: 'paid' } },
      data: { status: 'cancelled', paymentStatus: 'failed' },
    });
  });

  it('gives a freshly approved payment the full hour', async () => {
    const result = await run(payment({ updatedAt: new Date(Date.now() - 5 * 60 * 1000) }));
    expect(result).toEqual({ resolved: 'pending_transaction', paymentId: 'pay1' });
    expect(m.cancelPayment).not.toHaveBeenCalled();
    expect(m.tx.payment.updateMany).not.toHaveBeenCalled();
    expect(m.paymentUpdate).not.toHaveBeenCalled();
  });

  it('never cancels on a transaction Pi has not verified, and flags it for a human', async () => {
    const result = await run(
      payment(),
      piPayment({ transaction: { txid: 'tx1', verified: false, _link: '' } })
    );
    expect(result).toEqual({ resolved: 'pending_transaction', paymentId: 'pay1' });
    expect(m.cancelPayment).not.toHaveBeenCalled();
    expect(m.tx.payment.updateMany).not.toHaveBeenCalled();
    expect(flaggedReason()).toBe(
      REVIEW_REASON.transactionUnverified
    );
  });

  it("treats Pi's transaction_verified flag as a transaction even without a txid", async () => {
    const result = await run(
      payment(),
      piPayment({
        status: {
          developer_approved: true,
          transaction_verified: true,
          developer_completed: false,
          cancelled: false,
          user_cancelled: false,
        },
      })
    );
    expect(result).toEqual({ resolved: 'pending_transaction', paymentId: 'pay1' });
    expect(m.cancelPayment).not.toHaveBeenCalled();
  });

  it('does nothing destructive when Pi refuses the cancel, and flags it', async () => {
    m.cancelPayment.mockRejectedValue(new Error('Pi says no'));
    const result = await run();
    expect(result).toEqual({ resolved: 'pending_transaction', paymentId: 'pay1' });
    expect(m.tx.payment.updateMany).not.toHaveBeenCalled();
    expect(m.bookingUpdateMany).not.toHaveBeenCalled();
    expect(flaggedReason()).toBe(
      REVIEW_REASON.cancelRefused
    );
  });

  it('closes a payment our record never moved to approved too, when Pi approved it and no transaction exists', async () => {
    // This used to flag and leave it open. That was the unsafe behaviour A4 (D3)
    // changed: Pi approved the payment, so our own status lagging at pending is
    // our write losing a race, not evidence that nothing happened. No transaction
    // means Pi never saw money move, so it is closed like an approved stale row -
    // otherwise it holds an open payment on Pi and a 'processing' booking forever.
    const result = await run(payment({ status: 'pending' }));
    expect(result).toEqual({ resolved: 'cancelled_stale', paymentId: 'pay1' });
    expect(m.cancelPayment).toHaveBeenCalledWith('pi_1');
  });

  it('still flags a payment whose local status is neither approved, pending nor created', async () => {
    const result = await run(payment({ status: 'refund_requested' }));
    expect(result).toEqual({ resolved: 'pending_transaction', paymentId: 'pay1' });
    expect(m.cancelPayment).not.toHaveBeenCalled();
    expect(flaggedReason()).toBe(REVIEW_REASON.stillPending);
  });
});

describe('reconcilePiPayment — a payment that is terminal on our side', () => {
  it('closes it on Pi when Pi still holds it open', async () => {
    const result = await run(payment({ status: 'cancelled' }));
    expect(result).toEqual({ resolved: 'cancelled', paymentId: 'pay1' });
    expect(m.cancelPayment).toHaveBeenCalledWith('pi_1');
    expect(m.tx.payment.updateMany).not.toHaveBeenCalled();
  });

  it('leaves it alone when Pi carries a transaction', async () => {
    const result = await run(
      payment({ status: 'failed' }),
      piPayment({ transaction: { txid: 'tx1', verified: false, _link: '' } })
    );
    expect(result).toEqual({ resolved: 'failed', paymentId: 'pay1' });
    expect(m.cancelPayment).not.toHaveBeenCalled();
  });
});

describe('flagPaymentForReview — metadata merge (PAY-14)', () => {
  it('merges the review marker into the existing metadata instead of overwriting it', async () => {
    m.paymentFindUnique.mockResolvedValue({
      metadata: { memo: 'keep me', needsReview: { reason: 'earlier', since: '2026-12-01T00:00:00.000Z' } },
    });
    // A status the sweep only flags (not approved/pending/created): the point of
    // this case is the metadata merge, not which branch reached it.
    const result = await run(payment({ status: 'refund_requested' }));
    expect(result).toEqual({ resolved: 'pending_transaction', paymentId: 'pay1' });

    expect(m.paymentUpdate).not.toHaveBeenCalled();
    expect(m.executeRaw).toHaveBeenCalledTimes(1);
    const call = m.executeRaw.mock.calls[0] as unknown[];
    const sql = (call[0] as TemplateStringsArray).join('?');
    expect(sql).toContain('UPDATE "Payment"');
    expect(sql).toContain('COALESCE(metadata');
    expect(sql).toContain('||');
    const payload = JSON.parse(call[1] as string);
    expect(Object.keys(payload)).toEqual(['needsReview']);
    expect(payload.needsReview.reason).toBe(REVIEW_REASON.stillPending);
    expect(payload.needsReview.since).toBe('2026-12-01T00:00:00.000Z');
    expect(call[2]).toBe('pay1');
  });
});
