// @vitest-environment node
//
// A6: cancelling an unpaid booking without asking Pi.
//
// Case 1 of PATCH /api/bookings cancels a pending, unpaid booking outright, on
// the reasoning that no money ever moved. It never asked Pi, so a payment Pi
// still held open stayed open - and Pi allows one open payment per user, so the
// person's next payment was blocked by a booking they had just cancelled.
//
// The rule now: if an open payment for this booking has a Pi identifier, Pi is
// asked first. A transaction on it, an unreachable Pi, or a refused cancel are
// all 409 and change nothing. With no Pi identifier the behaviour is unchanged.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { NextRequest } from 'next/server';

const m = vi.hoisted(() => ({
  bookingFindUnique: vi.fn(),
  paymentFindFirst: vi.fn(),
  getPayment: vi.fn(),
  cancelPayment: vi.fn(),
  transition: vi.fn(),
  tx: {
    booking: { updateMany: vi.fn(), findUnique: vi.fn() },
    payment: { updateMany: vi.fn(), findMany: vi.fn() },
    paymentEvent: { create: vi.fn() },
  },
}));

vi.mock('@/lib/auth/guards', () => ({ requireUser: vi.fn().mockResolvedValue({ userId: 'u1' }) }));
vi.mock('@/lib/rate-limit', () => ({ checkRateLimit: vi.fn().mockResolvedValue(null) }));
vi.mock('@/lib/monitoring/sentry', () => ({ captureException: vi.fn() }));
vi.mock('@/lib/logger', () => ({ logger: { log: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock('@/lib/email/notifications', () => ({ sendRefundRequestEmail: vi.fn() }));
vi.mock('@/lib/pi-network/platform-api', () => ({
  getPayment: m.getPayment,
  cancelPayment: m.cancelPayment,
}));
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

const unpaid = {
  id: 'b1',
  userId: 'u1',
  bookingCode: 'C1',
  itemName: 'Hotel',
  totalPrice: 10,
  currency: 'USD',
  status: 'pending',
  paymentStatus: 'unpaid',
  user: { email: 'a@b.c', name: 'A', piWalletId: 'w' },
};

const piAnswered = (over: Record<string, unknown> = {}) => ({
  identifier: 'pi_1',
  status: {
    developer_approved: true,
    developer_completed: false,
    cancelled: false,
    transaction_verified: false,
  },
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  m.bookingFindUnique.mockResolvedValue(unpaid);
  m.paymentFindFirst.mockResolvedValue({ id: 'p1', piPaymentId: 'pi_1' });
  m.getPayment.mockResolvedValue(piAnswered());
  m.cancelPayment.mockResolvedValue(undefined);
  m.tx.booking.updateMany.mockResolvedValue({ count: 1 });
  m.tx.booking.findUnique.mockResolvedValue({ ...unpaid, status: 'cancelled' });
  m.tx.payment.findMany.mockResolvedValue([]);
  m.tx.payment.updateMany.mockResolvedValue({ count: 1 });
  m.tx.paymentEvent.create.mockResolvedValue({});
  m.transition.mockResolvedValue(true);
});

describe('PATCH /api/bookings — an unpaid booking whose payment is open on Pi', () => {
  it('cancels on Pi first, then locally', async () => {
    const res = await cancel();

    expect(res.status).toBe(200);
    expect(m.cancelPayment).toHaveBeenCalledWith('pi_1');
    expect(m.tx.booking.updateMany).toHaveBeenCalled();
    const cancelOrder = m.cancelPayment.mock.invocationCallOrder[0];
    const writeOrder = m.tx.booking.updateMany.mock.invocationCallOrder[0];
    expect(cancelOrder).toBeLessThan(writeOrder);
  });

  it('refuses when the payment carries a transaction, and changes nothing', async () => {
    m.getPayment.mockResolvedValue(piAnswered({ transaction: { txid: 'tx1', verified: true } }));

    const res = await cancel();

    expect(res.status).toBe(409);
    expect(m.cancelPayment).not.toHaveBeenCalled();
    expect(m.tx.booking.updateMany).not.toHaveBeenCalled();
  });

  it('refuses when only the transaction_verified flag is set', async () => {
    m.getPayment.mockResolvedValue(
      piAnswered({
        status: { ...piAnswered().status, transaction_verified: true },
      })
    );

    const res = await cancel();

    expect(res.status).toBe(409);
    expect(m.cancelPayment).not.toHaveBeenCalled();
    expect(m.tx.booking.updateMany).not.toHaveBeenCalled();
  });

  it('refuses when Pi cannot be reached, and changes nothing', async () => {
    m.getPayment.mockRejectedValue(new Error('network down'));

    const res = await cancel();

    expect(res.status).toBe(409);
    expect(m.cancelPayment).not.toHaveBeenCalled();
    expect(m.tx.booking.updateMany).not.toHaveBeenCalled();
  });

  it('refuses when Pi refuses the cancel, and changes nothing', async () => {
    m.cancelPayment.mockRejectedValue(new Error('Pi said no'));

    const res = await cancel();

    expect(res.status).toBe(409);
    expect(m.tx.booking.updateMany).not.toHaveBeenCalled();
  });

  it('cancels locally without asking Pi when the payment has no Pi identifier', async () => {
    m.paymentFindFirst.mockResolvedValue({ id: 'p1', piPaymentId: null });

    const res = await cancel();

    expect(res.status).toBe(200);
    expect(m.getPayment).not.toHaveBeenCalled();
    expect(m.cancelPayment).not.toHaveBeenCalled();
    expect(m.tx.booking.updateMany).toHaveBeenCalled();
  });
});
