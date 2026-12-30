// @vitest-environment node
//
// A3: Pi never approved the payment, but a transaction exists on it.
//
// The unapproved branch cancelled on Pi and then locally, on the reasoning that
// no approval means no money. A transaction says otherwise: an A2U send can
// land on Pi before the approval flag is read, and a txid is the one piece of
// evidence that money may have moved. When it exists, nothing is cancelled, on
// Pi or locally, and a human is told.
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
  status: 'pending',
  amount: 31.4,
  piPaymentId: 'pi_1',
  updatedAt: new Date(),
};

const unapproved = (over: Record<string, unknown> = {}) => ({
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
    developer_approved: false,
    transaction_verified: false,
    developer_completed: false,
    cancelled: false,
    user_cancelled: false,
  },
  created_at: new Date().toISOString(),
  ...over,
});

const run = (pi = unapproved()) =>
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
  m.cancelPayment.mockResolvedValue(undefined);
  m.transition.mockResolvedValue(true);
  m.tx.payment.updateMany.mockResolvedValue({ count: 1 });
  m.tx.paymentEvent.create.mockResolvedValue({});
});

describe('Pi never approved the payment', () => {
  it('cancels nothing, on Pi or locally, when a transaction exists', async () => {
    const result = await run(unapproved({ transaction: { txid: 'tx1', verified: false } }));

    expect(result).toMatchObject({ resolved: 'pending_transaction' });
    expect(flaggedReason()).toBe(REVIEW_REASON.transactionUnverified);
    expect(m.cancelPayment).not.toHaveBeenCalled();
    expect(m.transition).not.toHaveBeenCalled();
  });

  it('still cancels when there is no transaction at all', async () => {
    const result = await run();

    expect(result).toMatchObject({ resolved: 'cancelled_unapproved' });
    expect(m.cancelPayment).toHaveBeenCalledWith('pi_1');
    expect(m.transition).toHaveBeenCalled();
  });
});
