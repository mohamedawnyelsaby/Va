// @vitest-environment node
//
// Cancelling a processing booking left the payment open on Pi.
//
// The route asked Pi whether a transaction existed, refused when it could not
// tell or when one did, and then cancelled our row without ever telling Pi - so
// Pi kept the payment open, and Pi allows one open payment per user: the
// traveller's next attempt was blocked by a payment they believed they had
// cancelled. It also cancelled happily when no open payment row existed at all,
// which is the one case where nothing about Pi's state is known.
//
// The order is now: find the open payment, ask Pi, and close it on Pi first.
// Only when that succeeds does our row move. PAY-5's existing refusals (a
// transaction, an unreachable Pi) are unchanged.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { NextRequest } from 'next/server';

const m = vi.hoisted(() => ({
  bookingFindUnique: vi.fn(),
  paymentFindFirst: vi.fn(),
  getPayment: vi.fn(),
  cancelPayment: vi.fn(),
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
  m.cancelPayment.mockResolvedValue(undefined);
  m.tx.booking.updateMany.mockImplementation(async ({ where }: { where: { paymentStatus?: string } }) => ({
    count: where.paymentStatus === 'processing' ? 1 : 0,
  }));
  m.tx.payment.findMany.mockResolvedValue([]);
  m.tx.payment.updateMany.mockResolvedValue({ count: 1 });
  m.tx.paymentEvent.create.mockResolvedValue({});
  m.transition.mockResolvedValue(true);
});

describe('PATCH /api/bookings — cancelling the payment on Pi too', () => {
  it('closes the payment on Pi before moving our row', async () => {
    const res = await cancel();

    expect(res.status).toBe(200);
    expect(m.cancelPayment).toHaveBeenCalledTimes(1);
    expect(m.cancelPayment).toHaveBeenCalledWith('pi_1');
    // Pi first: the cancel happened before the case-3 booking write. Compare
    // against that write specifically - the route may have attempted the earlier
    // cases first, and their updateMany calls come earlier by design.
    const writeIndex = m.tx.booking.updateMany.mock.calls.findIndex(
      (c) => (c[0] as { data?: { paymentStatus?: string } }).data?.paymentStatus === 'failed'
    );
    expect(writeIndex).toBeGreaterThanOrEqual(0);
    const cancelOrder = m.cancelPayment.mock.invocationCallOrder[0];
    const writeOrder = m.tx.booking.updateMany.mock.invocationCallOrder[writeIndex];
    expect(cancelOrder).toBeLessThan(writeOrder);
  });

  it('refuses and changes nothing when Pi refuses the cancel', async () => {
    m.cancelPayment.mockRejectedValue(new Error('Pi said no'));

    const res = await cancel();

    expect(res.status).toBe(409);
    expect(cancelledTheBooking()).toBe(false);
    expect(m.transition).not.toHaveBeenCalled();
  });

  it('refuses when there is no open payment row to establish Pi state from', async () => {
    m.paymentFindFirst.mockResolvedValue(null);

    const res = await cancel();

    expect(res.status).toBe(409);
    expect(cancelledTheBooking()).toBe(false);
    // Nothing was asked and nothing was cancelled: the state is unknown.
    expect(m.cancelPayment).not.toHaveBeenCalled();
  });
});
