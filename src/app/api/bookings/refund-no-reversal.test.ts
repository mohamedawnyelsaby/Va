// @vitest-environment node
//
// Asking for a refund must not take the cashback. A request can be refused, or
// never processed, and the credit would be gone anyway (PAY-15).
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { NextRequest } from 'next/server';

const m = vi.hoisted(() => ({
  bookingFindUnique: vi.fn(),
  paymentFindFirst: vi.fn(),
  userUpdate: vi.fn(),
  paymentUpdate: vi.fn(),
  tx: {
    booking: { updateMany: vi.fn() },
    payment: { findMany: vi.fn(), findFirst: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
    paymentEvent: { create: vi.fn() },
    user: { findUnique: vi.fn(), update: vi.fn() },
  },
}));

vi.mock('@/lib/auth/guards', () => ({ requireUser: vi.fn().mockResolvedValue({ userId: 'u1' }) }));
vi.mock('@/lib/rate-limit', () => ({ checkRateLimit: vi.fn().mockResolvedValue(null) }));
vi.mock('@/lib/monitoring/sentry', () => ({ captureException: vi.fn() }));
vi.mock('@/lib/logger', () => ({ logger: { log: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock('@/lib/email/notifications', () => ({ sendRefundRequestEmail: vi.fn() }));
vi.mock('@/lib/pi-network/platform-api', () => ({ getPayment: vi.fn() }));
vi.mock('@/lib/db', () => ({
  TX_MAX_WAIT_MS: 10_000, TX_TIMEOUT_MS: 15_000, prisma: {
    $transaction: (fn: (t: typeof m.tx) => unknown) => fn(m.tx),
    booking: { findUnique: m.bookingFindUnique },
    payment: { findFirst: m.paymentFindFirst, update: m.paymentUpdate },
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

const paid = {
  id: 'b1',
  userId: 'u1',
  bookingCode: 'C1',
  itemName: 'Hotel',
  totalPrice: 10,
  currency: 'USD',
  status: 'confirmed',
  paymentStatus: 'paid',
  startDate: new Date(Date.now() + 10 * 86_400_000),
  user: { email: 'a@b.c', name: 'A', piWalletId: 'w' },
};

beforeEach(() => {
  vi.clearAllMocks();
  delete process.env.ADMIN_EMAIL;
  m.bookingFindUnique.mockResolvedValue(paid);
  // Case 1 (pending/unpaid) does not match; the refund request does.
  m.tx.booking.updateMany.mockImplementation(async ({ where }: { where: { status?: string } }) => ({
    count: where.status === 'confirmed' ? 1 : 0,
  }));
  m.tx.payment.findMany.mockResolvedValue([]);
  m.tx.payment.findFirst.mockResolvedValue({
    id: 'p1',
    userId: 'u1',
    metadata: { cashback: 0.2 },
  });
  m.tx.payment.update.mockResolvedValue({});
  m.tx.payment.updateMany.mockResolvedValue({ count: 1 });
  m.tx.paymentEvent.create.mockResolvedValue({});
  m.tx.user.findUnique.mockResolvedValue({ piBalance: 0.2 });
  m.tx.user.update.mockResolvedValue({});
});

describe('PATCH /api/bookings — the refund request', () => {
  it('a refund request does not touch the balance', async () => {
    const res = await cancel();

    expect(res.status).toBe(200);
    expect((await res.json()).status).toBe('refund_requested');
    expect(m.tx.user.update).not.toHaveBeenCalled();
    expect(m.tx.user.findUnique).not.toHaveBeenCalled();
    const marked = m.tx.payment.update.mock.calls.some(
      (c) => (c[0] as { data?: { metadata?: Record<string, unknown> } }).data?.metadata?.cashbackReversed !== undefined
    );
    expect(marked).toBe(false);
  });
});
