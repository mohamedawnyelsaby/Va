// @vitest-environment node
//
// A booking whose payment Pi approved but never completed sat at pending /
// processing: the sweep had not released it yet, and the user-facing cancel
// refused it, so the person was told they could not cancel a booking that was
// not even paid. They can now, but only after Pi is asked and only when the
// payment carries no transaction: an unreachable Pi is a refusal, never a
// silent cancel (PAY-5).
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { NextRequest } from 'next/server';

const m = vi.hoisted(() => ({
  bookingFindUnique: vi.fn(),
  paymentFindFirst: vi.fn(),
  getPayment: vi.fn(),
  transition: vi.fn(),
  tx: {
    booking: { updateMany: vi.fn() },
    payment: { updateMany: vi.fn(), findMany: vi.fn() },
    paymentEvent: { create: vi.fn() },
  },
}));

vi.mock('@/lib/auth/guards', () => ({ requireUser: vi.fn().mockResolvedValue({ userId: 'u1' }) }));
vi.mock('@/lib/rate-limit', () => ({ checkRateLimit: vi.fn().mockResolvedValue(null) }));
vi.mock('@/lib/monitoring/sentry', () => ({ captureException: vi.fn() }));
vi.mock('@/lib/logger', () => ({ logger: { log: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock('@/lib/email/notifications', () => ({ sendRefundRequestEmail: vi.fn() }));
// The cancel path now closes the payment on Pi too, so the fake must answer it.
vi.mock('@/lib/pi-network/platform-api', () => ({
  getPayment: m.getPayment,
  cancelPayment: vi.fn().mockResolvedValue(undefined),
}));
// The release moves the payment through the state machine (PAY-13).
vi.mock('@/lib/payments/state-machine', () => ({ transitionPayment: m.transition }));
vi.mock('@/lib/db', () => ({
  TX_MAX_WAIT_MS: 10_000, TX_TIMEOUT_MS: 15_000, prisma: {
    $transaction: (fn: (t: typeof m.tx) => unknown) => fn(m.tx),
    booking: { findUnique: m.bookingFindUnique, updateMany: m.tx.booking.updateMany },
    payment: { findFirst: m.paymentFindFirst },
  },
}));

import { PATCH } from '@/app/api/bookings/route';

const cancel = () =>
  PATCH(
    new Request('http://localhost/api/bookings', {
      method: 'PATCH',
      body: JSON.stringify({ bookingId: 'b1' }),
    }) as unknown as NextRequest
  );

/** The case 3 write itself, as opposed to the case 1 and case 2 updates. */
const cancelledTheBooking = () =>
  m.tx.booking.updateMany.mock.calls.some(
    (c) => (c[0] as { data?: { paymentStatus?: string } }).data?.paymentStatus === 'failed'
  );

const processing = {
  id: 'b1',
  userId: 'u1',
  bookingCode: 'C1',
  itemName: 'Hotel',
  totalPrice: 10,
  currency: 'USD',
  status: 'pending',
  paymentStatus: 'processing',
  user: { email: 'a@b.c', name: 'A', piWalletId: 'w' },
};

beforeEach(() => {
  vi.clearAllMocks();
  m.bookingFindUnique.mockResolvedValue(processing);
  m.paymentFindFirst.mockResolvedValue({ id: 'p1', piPaymentId: 'pi_1' });
  m.getPayment.mockResolvedValue({
    identifier: 'pi_1',
    status: { developer_approved: true, developer_completed: false, cancelled: false, transaction_verified: false },
  });
  // Case 1 only matches pending + unpaid; this booking is pending + processing,
  // so it never matches there and the case 3 update is the one that lands.
  m.tx.booking.updateMany.mockImplementation(async ({ where }: { where: { paymentStatus?: string } }) => ({
    count: where.paymentStatus === 'processing' ? 1 : 0,
  }));
  m.tx.payment.findMany.mockResolvedValue([]);
  m.tx.payment.updateMany.mockResolvedValue({ count: 1 });
  m.tx.paymentEvent.create.mockResolvedValue({});
  m.transition.mockResolvedValue(true);
});

describe('PATCH /api/bookings — a booking whose payment is still processing', () => {
  it('a traveller can cancel a booking whose payment is still processing', async () => {
    const res = await cancel();

    expect(res.status).toBe(200);
    expect((await res.json()).status).toBe('cancelled');
    expect(m.getPayment).toHaveBeenCalledWith('pi_1');
    // The payment moves through the state machine now (PAY-13).
    expect(m.transition).toHaveBeenCalledTimes(1);
    expect(m.tx.booking.updateMany).toHaveBeenCalledWith({
      where: { id: 'b1', userId: 'u1', status: 'pending', paymentStatus: 'processing' },
      data: { status: 'cancelled', paymentStatus: 'failed' },
    });
  });

  it('refuses when the payment already carries a transaction', async () => {
    m.getPayment.mockResolvedValue({
      identifier: 'pi_1',
      transaction: { txid: 'tx1', verified: true },
      status: { developer_approved: true, developer_completed: false, cancelled: false },
    });

    const res = await cancel();

    expect(res.status).toBe(409);
    expect(m.transition).not.toHaveBeenCalled();
    expect(cancelledTheBooking()).toBe(false);
  });

  it('refuses when Pi cannot be reached, and cancels nothing', async () => {
    m.getPayment.mockRejectedValue(new Error('Pi unreachable'));

    const res = await cancel();

    expect(res.status).toBe(409);
    expect(m.transition).not.toHaveBeenCalled();
    expect(cancelledTheBooking()).toBe(false);
  });

  it('refuses when the payment already completed, changing nothing', async () => {
    // The transition is what refuses now: the payment is no longer cancellable.
    m.transition.mockResolvedValue(false);

    const res = await cancel();

    expect(res.status).toBe(409);
    expect(cancelledTheBooking()).toBe(false);
  });
});
