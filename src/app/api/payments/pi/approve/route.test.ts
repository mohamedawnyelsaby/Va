// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const m = vi.hoisted(() => ({
  findPayment: vi.fn(),
  findConflict: vi.fn(),
  bindPayment: vi.fn(),
  findUser: vi.fn(),
  getPayment: vi.fn(),
  approvePayment: vi.fn(),
  tx: {
    // transitionPayment reads the row's status in the same transaction when
    // more than one starting status is allowed (PAY-13), so the fake answers it.
    payment: { updateMany: vi.fn(), findUnique: vi.fn() },
    paymentEvent: { create: vi.fn() },
    booking: { updateMany: vi.fn() },
  },
}));

vi.mock('@/lib/rate-limit', () => ({ checkRateLimit: vi.fn().mockResolvedValue(null) }));
vi.mock('@/lib/auth/guards', () => ({ requireUser: vi.fn().mockResolvedValue({ userId: 'u1' }) }));
vi.mock('@/lib/logger', () => ({ logger: { log: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock('@/lib/pi-network/platform-api', () => ({
  getPayment: m.getPayment,
  approvePayment: m.approvePayment,
}));
vi.mock('@/lib/db', () => ({
  TX_MAX_WAIT_MS: 10_000, TX_TIMEOUT_MS: 15_000, prisma: {
    $transaction: (fn: (t: typeof m.tx) => unknown) => fn(m.tx),
    payment: {
      findUnique: m.findPayment,
      findFirst: m.findConflict,
      updateMany: m.bindPayment,
    },
    user: { findUnique: m.findUser },
  },
}));

import { POST } from '@/app/api/payments/pi/approve/route';

const approve = () =>
  POST(
    new NextRequest('http://localhost/api/payments/pi/approve', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ paymentId: 'pay1', piPaymentId: 'pi_1234567890' }),
    })
  );

beforeEach(() => {
  // The closed-catalogue refusal has its own test in catalogue-closed.test.ts.
  process.env.CATALOG_OPEN = 'true';
  vi.clearAllMocks();
  m.findPayment.mockResolvedValue({
    id: 'pay1',
    userId: 'u1',
    bookingId: 'b1',
    amount: 31.4,
    status: 'pending',
    piPaymentId: null,
    metadata: {},
    booking: { status: 'pending', paymentStatus: 'unpaid' },
  });
  m.findConflict.mockResolvedValue(null);
  m.bindPayment.mockResolvedValue({ count: 1 });
  m.findUser.mockResolvedValue({ piWalletId: null });
  m.getPayment.mockResolvedValue({
    identifier: 'pi_1234567890',
    amount: 31.4,
    direction: 'user_to_app',
    metadata: { paymentId: 'pay1' },
    status: { developer_approved: false, cancelled: false, user_cancelled: false },
  });
  m.approvePayment.mockResolvedValue(undefined);
  m.tx.payment.updateMany.mockResolvedValue({ count: 1 });
  m.tx.payment.findUnique.mockResolvedValue({ status: 'pending' });
  m.tx.booking.updateMany.mockResolvedValue({ count: 1 });
});

describe('POST /api/payments/pi/approve — the transition result is not ignored', () => {
  it('answers 409 and leaves the booking alone when the payment was no longer pending', async () => {
    // Another path (booking cancel, reconciler) closed the payment first, so the
    // compare-and-set matches nothing.
    m.tx.payment.updateMany.mockResolvedValue({ count: 0 });
    const res = await approve();
    expect(res.status).toBe(409);
    expect((await res.json()).success).toBeUndefined();
    expect(m.tx.booking.updateMany).not.toHaveBeenCalled();
    expect(m.tx.paymentEvent.create).not.toHaveBeenCalled();
  });

  it('moves the booking to processing and reports success when the transition lands', async () => {
    const res = await approve();
    expect(res.status).toBe(200);
    expect((await res.json()).success).toBe(true);
    expect(m.tx.booking.updateMany).toHaveBeenCalledWith({
      where: { id: 'b1', paymentStatus: 'unpaid' },
      data: { paymentStatus: 'processing' },
    });
  });
});
