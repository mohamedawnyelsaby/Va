// @vitest-environment node
//
// The sweep releases a booking an hour after Pi approved a payment that never
// carried a transaction. It did that silently: no email, no notice, the booking
// simply gone. It now tells the traveller (PAY-5).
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
  sendCancellation: vi.fn(),
  stuckSince: vi.fn(),
  tx: { payment: { updateMany: vi.fn(), findUnique: vi.fn() }, paymentEvent: { create: vi.fn() } },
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
vi.mock('@/lib/payments/stuck-clock', () => ({ paymentStuckSince: m.stuckSince }));
vi.mock('@/lib/email/notifications', () => ({ sendBookingCancellation: m.sendCancellation }));
// The notice is sent after the response in production; here it is awaited so the
// assertion sees it.
vi.mock('@/lib/after-response', () => ({
  runAfterResponse: async (_label: string, task: () => Promise<unknown>) => {
    await task();
  },
}));

import { reconcilePiPayment } from '@/lib/payments/reconcile';

const HOUR = 60 * 60 * 1000;

beforeEach(() => {
  vi.clearAllMocks();
  m.cancelPayment.mockResolvedValue(undefined);
  m.paymentFindUnique.mockResolvedValue({ metadata: {} });
  m.paymentUpdate.mockResolvedValue({});
  m.bookingUpdateMany.mockResolvedValue({ count: 1 });
  m.bookingFindUnique.mockResolvedValue({
    bookingCode: 'VA-123',
    user: { email: 'guest@example.test', name: 'Guest' },
  });
  m.tx.payment.updateMany.mockResolvedValue({ count: 1 });
  m.tx.payment.findUnique.mockResolvedValue({ status: 'approved' });
  m.tx.paymentEvent.create.mockResolvedValue({});
  m.stuckSince.mockReturnValue(new Date(Date.now() - 2 * HOUR));
});

describe('the sweep releasing a booking', () => {
  it('tells the traveller when the sweep releases their booking', async () => {
    const result = await reconcilePiPayment({
      payment: {
        id: 'pay1',
        bookingId: 'b1',
        status: 'approved',
        amount: 31.4,
        piPaymentId: 'pi_1',
        updatedAt: new Date(Date.now() - 2 * HOUR),
      } as never,
      piPayment: {
        identifier: 'pi_1',
        user_uid: 'uid1',
        amount: 31.4,
        memo: 'Va Travel',
        metadata: { paymentId: 'pay1' },
        direction: 'user_to_app',
        status: { developer_approved: true, developer_completed: false, cancelled: false, user_cancelled: false },
      } as never,
      piPaymentId: 'pi_1',
      requestId: 'r1',
      source: 'reconcile',
    });

    expect(result).toEqual({ resolved: 'cancelled_stale', paymentId: 'pay1' });
    expect(m.bookingUpdateMany).toHaveBeenCalledWith({
      where: { id: 'b1', paymentStatus: { not: 'paid' } },
      data: { status: 'cancelled', paymentStatus: 'failed' },
    });
    expect(m.sendCancellation).toHaveBeenCalledTimes(1);
    expect(m.sendCancellation).toHaveBeenCalledWith(
      'guest@example.test',
      'VA-123',
      'Guest',
      'Your payment was never completed, so the booking was released.'
    );
  });
});
