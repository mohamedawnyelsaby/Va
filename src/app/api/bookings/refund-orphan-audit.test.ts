// @vitest-environment node
//
// With ADMIN_EMAIL unset the refund request email reaches nobody, and until now
// nothing in the app showed the request either. It is now recorded in the audit
// log so an admin can find it (PAY-17).
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { NextRequest } from 'next/server';

const m = vi.hoisted(() => ({
  bookingFindUnique: vi.fn(),
  paymentFindFirst: vi.fn(),
  auditCreate: vi.fn(),
  tx: {
    booking: { updateMany: vi.fn() },
    payment: { findMany: vi.fn(), findFirst: vi.fn(), updateMany: vi.fn(), update: vi.fn() },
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
    payment: { findFirst: m.paymentFindFirst },
    auditLog: { create: m.auditCreate },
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

beforeEach(() => {
  vi.clearAllMocks();
  delete process.env.ADMIN_EMAIL;
  m.bookingFindUnique.mockResolvedValue({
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
  });
  m.tx.booking.updateMany.mockImplementation(async ({ where }: { where: { status?: string } }) => ({
    count: where.status === 'confirmed' ? 1 : 0,
  }));
  m.tx.payment.findMany.mockResolvedValue([]);
  m.tx.payment.findFirst.mockResolvedValue({ id: 'p1', userId: 'u1', metadata: {} });
  m.tx.payment.updateMany.mockResolvedValue({ count: 1 });
  m.tx.paymentEvent.create.mockResolvedValue({});
  m.paymentFindFirst.mockResolvedValue({ id: 'p1', amount: 10, currency: 'PI' });
  m.auditCreate.mockResolvedValue({});
});

describe('PATCH /api/bookings — a refund request nobody can be emailed about', () => {
  it('records the request in the audit log when ADMIN_EMAIL is unset', async () => {
    const res = await cancel();

    expect(res.status).toBe(200);
    expect(m.auditCreate).toHaveBeenCalledTimes(1);
    expect(m.auditCreate.mock.calls[0][0].data).toMatchObject({
      action: 'refund_request_no_admin_email',
      entityType: 'payment',
      entityId: 'p1',
    });
    expect(JSON.parse(m.auditCreate.mock.calls[0][0].data.changes)).toEqual({ bookingId: 'b1' });
  });
});
