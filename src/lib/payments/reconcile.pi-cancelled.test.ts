// @vitest-environment node
//
// A2: Pi says the payment was cancelled, but a transaction exists on it.
//
// The cancel branch mirrored Pi's answer and cancelled our row, then released the
// booking, without ever looking at the transaction. A payment can be reported
// cancelled by Pi and still carry a txid - a cancelled A2U send that went through
// anyway is exactly that - so mirroring the cancel released a booking that had
// been paid for. Nothing here may cancel when a transaction exists, verified or
// not: an unverified transaction is money that may have moved.
import { describe, it, expect, vi, beforeEach } from 'vitest';

const m = vi.hoisted(() => ({
  paymentFindUnique: vi.fn(),
  paymentUpdate: vi.fn(),
  executeRaw: vi.fn(),
  bookingUpdateMany: vi.fn(),
  cancelPayment: vi.fn(),
  completePayment: vi.fn(),
  getPayment: vi.fn(),
  transition: vi.fn(),
  tx: { payment: { updateMany: vi.fn() }, paymentEvent: { create: vi.fn() } },
}));

vi.mock('@/lib/db', () => ({
  TX_MAX_WAIT_MS: 10_000, TX_TIMEOUT_MS: 15_000, prisma: {
    $transaction: (fn: (t: typeof m.tx) => unknown) => fn(m.tx),
    payment: { findUnique: m.paymentFindUnique, update: m.paymentUpdate },
    $executeRaw: m.executeRaw,
    booking: { updateMany: m.bookingUpdateMany },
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

import { reconcilePiPayment, REVIEW_REASON } from '@/lib/payments/reconcile';

const payment = {
  id: 'pay1',
  bookingId: 'b1',
  status: 'approved',
  amount: 31.4,
  piPaymentId: 'pi_1',
  updatedAt: new Date(),
};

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
    cancelled: true,
    user_cancelled: false,
  },
  created_at: new Date().toISOString(),
  ...over,
});

const run = (pi = piPayment()) =>
  reconcilePiPayment({
    payment: payment as never,
    piPayment: pi as never,
    piPaymentId: 'pi_1',
    requestId: 'r1',
    source: 'reconcile',
  });

const flaggedReason = (): string | undefined => {
  const call = m.executeRaw.mock.calls.at(-1);
  if (!call) {return undefined;}
  return (JSON.parse((call as unknown[])[1] as string) as { needsReview?: { reason?: string } })
    .needsReview?.reason;
};

beforeEach(() => {
  vi.clearAllMocks();
  m.paymentFindUnique.mockResolvedValue({ metadata: {} });
  m.paymentUpdate.mockResolvedValue({});
  m.executeRaw.mockResolvedValue(1);
  m.bookingUpdateMany.mockResolvedValue({ count: 1 });
  m.transition.mockResolvedValue(true);
  m.tx.payment.updateMany.mockResolvedValue({ count: 1 });
  m.tx.paymentEvent.create.mockResolvedValue({});
});

describe('Pi reports the payment cancelled', () => {
  it('cancels nothing when the transaction is verified, and flags it', async () => {
    const result = await run(piPayment({ transaction: { txid: 'tx1', verified: true } }));

    expect(result).toMatchObject({ resolved: 'pending_transaction' });
    expect(flaggedReason()).toBe(REVIEW_REASON.transactionUnverified);
    expect(m.transition).not.toHaveBeenCalled();
    expect(m.bookingUpdateMany).not.toHaveBeenCalled();
  });

  it('cancels nothing when the transaction exists but is not verified', async () => {
    const result = await run(piPayment({ transaction: { txid: 'tx1', verified: false } }));

    expect(result).toMatchObject({ resolved: 'pending_transaction' });
    expect(flaggedReason()).toBe(REVIEW_REASON.transactionUnverified);
    expect(m.transition).not.toHaveBeenCalled();
    expect(m.bookingUpdateMany).not.toHaveBeenCalled();
  });

  it('cancels nothing when only the transaction_verified flag is set', async () => {
    const result = await run(
      piPayment({ status: { ...piPayment().status, transaction_verified: true } })
    );

    expect(result).toMatchObject({ resolved: 'pending_transaction' });
    expect(m.transition).not.toHaveBeenCalled();
    expect(m.bookingUpdateMany).not.toHaveBeenCalled();
  });

  it('still cancels when there is no transaction at all', async () => {
    const result = await run();

    expect(result).toMatchObject({ resolved: 'cancelled' });
    expect(m.transition).toHaveBeenCalled();
    expect(m.bookingUpdateMany).toHaveBeenCalledWith({
      where: { id: 'b1', paymentStatus: { not: 'paid' } },
      data: { status: 'cancelled', paymentStatus: 'failed' },
    });
  });

  it('leaves the booking alone when the transition did not happen', async () => {
    m.transition.mockResolvedValue(false);

    const result = await run();

    expect(result).toMatchObject({ resolved: 'cancelled' });
    expect(m.transition).toHaveBeenCalled();
    // The row was already in another state: releasing its booking would release
    // a room for a payment that is still whatever it was.
    expect(m.bookingUpdateMany).not.toHaveBeenCalled();
  });
});
