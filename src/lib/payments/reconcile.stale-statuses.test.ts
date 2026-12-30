// @vitest-environment node
//
// A4 (D3): a payment Pi approved, with no transaction at all, that our own row
// still calls pending or created.
//
// The sweep only closed rows it called 'approved'. A payment Pi approved while
// our write sat at 'pending' or 'created' was flagged instead, so it stayed open
// on Pi (one open payment per user) and its booking stayed at 'processing' -
// neither payable nor cancellable - forever. No transaction means Pi never saw
// money move, so it is closed the same way an approved stale row is.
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
  transition: vi.fn(),
  sendCancellation: vi.fn(),
  tx: { payment: { updateMany: vi.fn() }, paymentEvent: { create: vi.fn() } },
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
vi.mock('@/lib/payments/finalize', () => ({ finalizePayment: vi.fn() }));
vi.mock('@/lib/payments/state-machine', () => ({ transitionPayment: m.transition }));
vi.mock('@/lib/email/notifications', () => ({ sendBookingCancellation: m.sendCancellation }));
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

const approvedOnPi = (over: Record<string, unknown> = {}) => ({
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
  created_at: new Date(Date.now() - 2 * HOUR).toISOString(),
  ...over,
});

const run = (p = payment(), pi = approvedOnPi()) =>
  reconcilePiPayment({
    payment: p as never,
    piPayment: pi as never,
    piPaymentId: 'pi_1',
    requestId: 'r1',
    source: 'reconcile',
  });

beforeEach(() => {
  vi.clearAllMocks();
  m.paymentFindUnique.mockResolvedValue({ metadata: {} });
  m.paymentUpdate.mockResolvedValue({});
  m.executeRaw.mockResolvedValue(1);
  m.bookingUpdateMany.mockResolvedValue({ count: 1 });
  m.bookingFindUnique.mockResolvedValue({ bookingCode: 'C1', user: { email: 'g@example.test', name: 'G' } });
  m.cancelPayment.mockResolvedValue(undefined);
  m.transition.mockResolvedValue(true);
  m.tx.payment.updateMany.mockResolvedValue({ count: 1 });
  m.tx.paymentEvent.create.mockResolvedValue({});
});

describe('approved on Pi, no transaction, an hour old', () => {
  for (const status of ['approved', 'pending', 'created']) {
    it(`closes a row our record still calls ${status}`, async () => {
      const result = await run(payment({ status }));

      expect(result).toMatchObject({ resolved: 'cancelled_stale' });
      expect(m.cancelPayment).toHaveBeenCalledWith('pi_1');
      expect(m.transition).toHaveBeenCalled();
      expect(m.bookingUpdateMany).toHaveBeenCalledWith({
        where: { id: 'b1', paymentStatus: { not: 'paid' } },
        data: { status: 'cancelled', paymentStatus: 'failed' },
      });
    });
  }

  it('leaves a payment younger than the hour alone', async () => {
    const result = await run(payment({ status: 'pending', updatedAt: new Date() }), approvedOnPi({ created_at: new Date().toISOString() }));

    expect(result).toMatchObject({ resolved: 'pending_transaction' });
    expect(m.cancelPayment).not.toHaveBeenCalled();
    expect(m.transition).not.toHaveBeenCalled();
  });

  it('flags and changes nothing when Pi refuses the cancel', async () => {
    m.cancelPayment.mockRejectedValue(new Error('Pi said no'));

    const result = await run(payment({ status: 'pending' }));

    expect(result).toMatchObject({ resolved: 'pending_transaction' });
    expect(m.transition).not.toHaveBeenCalled();
    expect(m.bookingUpdateMany).not.toHaveBeenCalled();
    const call = m.executeRaw.mock.calls.at(-1);
    const reason = (JSON.parse((call as unknown[])[1] as string) as { needsReview?: { reason?: string } })
      .needsReview?.reason;
    expect(reason).toBe(REVIEW_REASON.cancelRefused);
  });

  it('flags and cancels nothing when a transaction exists', async () => {
    const result = await run(
      payment({ status: 'pending' }),
      approvedOnPi({ transaction: { txid: 'tx1', verified: false } })
    );

    expect(result).toMatchObject({ resolved: 'pending_transaction' });
    expect(m.cancelPayment).not.toHaveBeenCalled();
    expect(m.transition).not.toHaveBeenCalled();
  });

  it('does not release a booking that is already paid', async () => {
    m.transition.mockResolvedValue(true);
    await run(payment({ status: 'created' }));

    // The release is guarded in the WHERE clause, not in JS: a booking paid
    // between the read and the update must not be cancelled.
    expect(m.bookingUpdateMany.mock.calls[0][0].where.paymentStatus).toEqual({ not: 'paid' });
  });
});
