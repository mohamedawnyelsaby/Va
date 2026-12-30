// @vitest-environment node
//
// A1 (PAY-1): a reconcile pass that refuses a payment must leave a durable
// marker. The refusal branch used to return without writing anything, so a
// payment that failed verification sat exactly as it was and the only trace was
// a Sentry event: the next pass re-read it, refused it again, and nobody could
// find it in the database.
//
// What this pins: the marker is written, it names the problems, and nothing is
// cancelled on that path - a refused payment is a human's problem, not a
// cancellation.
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
  captureException: vi.fn(),
  tx: {
    payment: { updateMany: vi.fn() },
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
vi.mock('@/lib/monitoring/sentry', () => ({ captureException: m.captureException }));
vi.mock('@/lib/pi-network/platform-api', () => ({
  cancelPayment: m.cancelPayment,
  completePayment: m.completePayment,
  getPayment: m.getPayment,
}));
vi.mock('@/lib/payments/finalize', () => ({ finalizePayment: m.finalize }));
vi.mock('@/lib/email/notifications', () => ({ sendBookingCancellation: vi.fn() }));
vi.mock('@/lib/after-response', () => ({
  runAfterResponse: async (_label: string, task: () => Promise<unknown>) => {
    await task();
  },
}));

import { reconcilePiPayment } from '@/lib/payments/reconcile';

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

/** The marker written by the atomic metadata merge inside flagPaymentForReview. */
const flagged = (): { reason?: string } | undefined => {
  const call = m.executeRaw.mock.calls.at(-1);
  if (!call) {return undefined;}
  const payload = JSON.parse((call as unknown[])[1] as string);
  return payload.needsReview;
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
  m.tx.paymentEvent.create.mockResolvedValue({});
});

describe('a payment that fails verification during reconcile', () => {
  it('writes the review marker, names every problem, and cancels nothing', async () => {
    // Pi reports a different amount from ours: the one case where finalising
    // would credit a payment the guest did not make.
    // A verified transaction, so the pass reaches the verification branch: with
    // no transaction the stale-payment branch answers first and this case never
    // gets there.
    const result = await run(
      payment(),
      piPayment({ amount: 99, transaction: { txid: 'tx1', verified: true } })
    );

    expect(result).toMatchObject({ resolved: 'refused', problems: ['amount mismatch'] });

    // The marker is the durable trace. Without it this payment is invisible
    // outside Sentry, which is what A1 is about.
    expect(flagged()).toMatchObject({ reason: 'amount mismatch' });

    // A refusal is not a cancellation: money may have moved and Pi's own view
    // has to stay untouched until a human looks.
    expect(m.cancelPayment).not.toHaveBeenCalled();
    expect(m.tx.payment.updateMany).not.toHaveBeenCalled();
    expect(m.bookingUpdateMany).not.toHaveBeenCalled();
  });

  it('names all the problems when there is more than one', async () => {
    const result = await run(
      payment(),
      piPayment({
        amount: 99,
        direction: 'app_to_user',
        transaction: { txid: 'tx1', verified: true },
      })
    );

    expect(result).toMatchObject({
      resolved: 'refused',
      problems: ['amount mismatch', 'wrong direction'],
    });
    expect(flagged()?.reason).toBe('amount mismatch; wrong direction');
  });
});
