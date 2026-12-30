// @vitest-environment node
//
// A payment can be sitting in status `created`: Pi took the payment request and
// nobody completed it. The sweep could not see those rows at all, so a person
// who abandoned checkout, or whose Pi app died mid-payment, held a booking and a
// payment record that nothing ever closed or finalized (DATA-4).
import { describe, it, expect, vi, beforeEach } from 'vitest';

const m = vi.hoisted(() => ({
  paymentFindUnique: vi.fn(),
  paymentUpdate: vi.fn(),
  bookingUpdateMany: vi.fn(),
  bookingFindUnique: vi.fn(),
  cancelPayment: vi.fn(),
  completePayment: vi.fn(),
  getPayment: vi.fn(),
  finalize: vi.fn(),
  tx: {
    payment: { updateMany: vi.fn() },
    paymentEvent: { create: vi.fn() },
  },
}));

vi.mock('@/lib/db', () => ({
  TX_MAX_WAIT_MS: 10_000, TX_TIMEOUT_MS: 15_000, prisma: {
    $transaction: (fn: (t: typeof m.tx) => unknown) => fn(m.tx),
    payment: { findUnique: m.paymentFindUnique, update: m.paymentUpdate },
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

beforeEach(() => {
  vi.clearAllMocks();
  m.cancelPayment.mockResolvedValue(undefined);
  m.paymentFindUnique.mockResolvedValue({ metadata: {} });
  m.paymentUpdate.mockResolvedValue({});
  m.bookingUpdateMany.mockResolvedValue({ count: 1 });
  m.bookingFindUnique.mockResolvedValue({
    bookingCode: 'C1',
    user: { email: 'guest@example.test', name: 'Guest' },
  });
  m.tx.payment.updateMany.mockResolvedValue({ count: 1 });
  m.tx.paymentEvent.create.mockResolvedValue({});
  m.finalize.mockResolvedValue({ finalized: true, cashback: 0 });
});

describe('reconcilePiPayment — a payment in created', () => {
  it('finalizes a created row when Pi reports a verified transaction', async () => {
    const result = await run(
      payment({ status: 'created' }),
      piPayment({ transaction: { txid: 'tx9', verified: true, _link: '' } })
    );

    expect(result.resolved).toBe('finalized');
    expect(m.finalize).toHaveBeenCalledTimes(1);
    expect(m.finalize.mock.calls[0][0].allowedFrom).toContain('created');
    expect(m.cancelPayment).not.toHaveBeenCalled();
  });

  it('cancels a created row with no transaction instead of finalizing it', async () => {
    // Pi never approved it and no money moved: the same path a pending row
    // takes, and the row's own risk check - cancelled, never finalized.
    const result = await run(
      payment({ status: 'created' }),
      piPayment({ status: { developer_approved: false, transaction_verified: false, developer_completed: false, cancelled: false, user_cancelled: false } })
    );

    expect(result).toEqual({ resolved: 'cancelled_unapproved', paymentId: 'pay1' });
    expect(m.finalize).not.toHaveBeenCalled();
    expect(m.tx.payment.updateMany.mock.calls[0][0].data.status).toBe('cancelled');
  });
});
