// @vitest-environment node
//
// An admin has to be able to give money back for a booking that has already
// started. The user-facing cancel path refuses those (bookings route requires
// startDate > now) and the refund queue only accepts a payment that already has
// a recorded request, so before this route action there was no way in for
// anyone, admin included.
import { describe, it, expect, vi, beforeEach } from 'vitest';

const m = vi.hoisted(() => ({
  requireAdmin: vi.fn(),
  bookingFindUnique: vi.fn(),
  paymentFindFirst: vi.fn(),
  paymentFindUnique: vi.fn(),
  paymentUpdateMany: vi.fn(),
  paymentCreate: vi.fn(),
  eventCreate: vi.fn(),
  userFindUnique: vi.fn(),
  userUpdate: vi.fn(),
  auditCreate: vi.fn(),
  executeRaw: vi.fn(),
  bookingUpdateMany: vi.fn(),
  paymentFindMany: vi.fn(),
}));

vi.mock('@/lib/logger', () => ({ logger: { log: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock('@/lib/rate-limit', () => ({ checkRateLimit: vi.fn().mockResolvedValue(null) }));
vi.mock('@/lib/auth/guards', () => ({ requireAdmin: m.requireAdmin }));

vi.mock('@/lib/db', () => {
  const tx = {
    payment: {
      updateMany: m.paymentUpdateMany,
      update: m.paymentUpdateMany,
      findUnique: m.paymentFindUnique,
      findFirst: m.paymentFindFirst,
    },
    paymentEvent: { create: m.eventCreate },
    booking: { updateMany: m.bookingUpdateMany },
    user: { findUnique: m.userFindUnique, update: m.userUpdate },
    // markRefunded reverses the cashback with one atomic merge (PAY-15).
    $executeRaw: m.executeRaw,
  };
  return {
    TX_MAX_WAIT_MS: 10_000,
    TX_TIMEOUT_MS: 15_000,
    prisma: {
      $transaction: (fn: (t: typeof tx) => unknown) => fn(tx),
      booking: { findUnique: m.bookingFindUnique, updateMany: m.bookingUpdateMany },
      payment: {
        findFirst: m.paymentFindFirst,
        findUnique: m.paymentFindUnique,
        updateMany: m.paymentUpdateMany,
        create: m.paymentCreate,
        findMany: m.paymentFindMany,
      },
      paymentEvent: { create: m.eventCreate },
      user: { findUnique: m.userFindUnique, update: m.userUpdate },
      auditLog: { create: m.auditCreate },
    },
  };
});

vi.mock('@/lib/pi-network/a2u', async () => {
  class A2UPostSubmitError extends Error {
    constructor(message: string, public identifier: string, public txid: string) {
      super(message);
    }
  }
  return { sendA2UPayment: vi.fn(), A2UPostSubmitError };
});

import { NextRequest } from 'next/server';
import { Prisma } from '@prisma/client';

import { GET, POST } from '@/app/api/admin/refunds/route';

const post = (body: unknown) =>
  POST(
    new Request('http://localhost/api/admin/refunds', { method: 'POST', body: JSON.stringify(body) }) as unknown as NextRequest
  );

/** A booking that finished two weeks ago: exactly the case that cannot be refunded today. */
const pastStay = {
  id: 'b1',
  status: 'confirmed',
  paymentStatus: 'paid',
  startDate: new Date('2026-12-01T00:00:00Z'),
  endDate: new Date('2026-12-05T00:00:00Z'),
  userId: 'u1',
};

const completedPayment = {
  id: 'p1',
  userId: 'u1',
  bookingId: 'b1',
  status: 'completed',
  amount: 10,
  piTxid: 'tx1',
  metadata: { cashback: 0.2 },
  refundRequestedAt: null as Date | null,
  refundProcessingAt: null as Date | null,
  refundedAt: null as Date | null,
  refundTxid: null as string | null,
  refundReason: null as string | null,
  refundedBy: null as string | null,
  user: { piWalletId: 'pi-uid' },
  booking: { bookingCode: 'C1' },
};

beforeEach(() => {
  vi.clearAllMocks();
  m.requireAdmin.mockResolvedValue({ userId: 'admin1' });
  m.bookingFindUnique.mockResolvedValue(pastStay);
  m.paymentFindFirst.mockResolvedValue(completedPayment);
  m.paymentFindUnique.mockResolvedValue(completedPayment);
  m.paymentUpdateMany.mockResolvedValue({ count: 1 });
  m.eventCreate.mockResolvedValue({});
  m.auditCreate.mockResolvedValue({});
  m.bookingUpdateMany.mockResolvedValue({ count: 1 });
  m.userFindUnique.mockResolvedValue({ piBalance: 5 });
  m.userUpdate.mockResolvedValue({});
});

describe('POST /api/admin/refunds — a booking that has already started', () => {
  it('records an admin refund request for a past stay', async () => {
    const res = await post({ action: 'request', bookingId: 'b1', reason: 'Guest could not travel, stay already begun' });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.paymentId).toBe('p1');
    expect(body.refundRequestedAt).toBeTruthy();

    // The request is what the refund queue reads, so it has to be on the payment.
    const flag = m.paymentUpdateMany.mock.calls.find(
      (c) => c[0]?.data?.refundRequestedAt instanceof Date
    );
    if (!flag) {throw new Error('no refund request was written to the payment');}
    expect(flag[0].data.refundReason).toBe('Guest could not travel, stay already begun');

    // Who asked and why is on the payment history, attributed to the admin.
    const event = m.eventCreate.mock.calls[0][0].data;
    expect(event.actor).toBe('admin:admin1');
    expect(event.reason).toMatch(/admin/i);
    expect(event.reason).toMatch(/stay already begun/);

    // ...and in the audit log.
    const audit = m.auditCreate.mock.calls[0][0].data;
    expect(audit.userId).toBe('admin1');
    expect(audit.entityId).toBe('p1');
    expect(audit.action).toMatch(/refund/i);

    // The cashback is NOT reversed here. It is reversed when the refund is
    // actually recorded, in markRefunded, exactly as on the user path (PAY-15);
    // refund.reversal.test.ts asserts the deduction there.
    expect(m.userUpdate).not.toHaveBeenCalled();

    // No second payment row: one active payment per booking is untouched.
    expect(m.paymentCreate).not.toHaveBeenCalled();
  });

  it('refunds a past stay in one call when the admin has the txid', async () => {
    // The request is written first, so by the time the money step reads the
    // payment it carries the request; the txid is not already used.
    m.paymentFindFirst.mockReset();
    m.paymentFindFirst.mockResolvedValueOnce(completedPayment).mockResolvedValueOnce(null);
    m.paymentFindUnique.mockResolvedValue({ ...completedPayment, refundRequestedAt: new Date() });
    m.paymentUpdateMany.mockResolvedValue({ count: 1 });
    const res = await post({
      action: 'refund_manual',
      bookingId: 'b1',
      txid: 'refund-tx-123456',
      // PAY-3: the amount is required and must match the payment.
      amount: 10,
      reason: 'Stay already begun, guest asked for the money back',
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.txid).toBe('refund-tx-123456');

    // The existing manual-refund path did the money movement.
    const refund = m.paymentUpdateMany.mock.calls.find((c) => c[0]?.data?.refundedAt instanceof Date);
    if (!refund) {throw new Error('the manual refund path never recorded the txid');}
    expect(refund[0].data).toEqual(
      expect.objectContaining({ refundTxid: 'refund-tx-123456', refundedBy: 'admin1' })
    );
    expect(m.bookingUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: { status: 'refunded', paymentStatus: 'refunded' } })
    );
    expect(m.paymentCreate).not.toHaveBeenCalled();
  });

  it('refuses a booking with no completed payment', async () => {
    m.paymentFindFirst.mockResolvedValue(null);
    const res = await post({ action: 'request', bookingId: 'b1', reason: 'No money moved' });
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/no completed payment/i);
  });

  it('refuses an already refunded payment', async () => {
    m.paymentFindFirst.mockResolvedValue({
      ...completedPayment,
      status: 'refunded',
      refundedAt: new Date('2026-12-06T00:00:00Z'),
    });
    const res = await post({ action: 'request', bookingId: 'b1', reason: 'Again' });
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/already refunded/i);
  });

  it('requires a reason', async () => {
    const res = await post({ action: 'request', bookingId: 'b1', reason: '   ' });
    expect(res.status).toBe(400);
  });

  it('is admin only', async () => {
    const { NextResponse } = await import('next/server');
    m.requireAdmin.mockResolvedValue({ response: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) });
    const res = await post({ action: 'request', bookingId: 'b1', reason: 'anything' });
    expect(res.status).toBe(403);
    expect(m.paymentUpdateMany).not.toHaveBeenCalled();
  });
});

describe('POST /api/admin/refunds — an admin request does not take the cashback', () => {
  it('leaves the balance alone and writes no cashbackReversed', async () => {
    // The admin entrance had the same defect as the user one: the reversal ran
    // at request time, for a refund that may never be sent (PAY-15).
    m.bookingFindUnique.mockResolvedValue({
      id: 'b1',
      status: 'confirmed',
      paymentStatus: 'paid',
      startDate: new Date('2026-12-01T00:00:00Z'),
      endDate: new Date('2026-12-03T00:00:00Z'),
      itemName: 'Hotel',
      bookingCode: 'C1',
      totalPrice: 10,
      currency: 'USD',
      userId: 'u1',
      hotelId: 'h1',
      rooms: 1,
      roomType: 'Deluxe',
      user: { id: 'u1', email: 'a@b.c', name: 'A' },
      payments: [{ id: 'p1', status: 'completed', amount: 10, currency: 'USD', piTxid: 'tx1', refundRequestedAt: null }],
    });

    const res = await post({ action: 'request', bookingId: 'b1', reason: 'Guest asked by email' });

    expect(res.status).toBe(200);
    expect(m.userUpdate).not.toHaveBeenCalled();
    const marked = m.paymentUpdateMany.mock.calls.some(
      (c) => (c[0] as { data?: { metadata?: Record<string, unknown> } }).data?.metadata?.cashbackReversed !== undefined
    );
    expect(marked).toBe(false);
  });
});

describe('GET /api/admin/refunds — the review state', () => {
  const get = (state: string) =>
    GET(new NextRequest(`http://localhost/api/admin/refunds?state=${state}`));

  beforeEach(() => {
    vi.clearAllMocks();
    m.requireAdmin.mockResolvedValue({ userId: 'admin1' });
  });

  it('state=review lists the payments a human must look at', async () => {
    // One row with a marker, one whose metadata is null: the second must not
    // make the query or the route throw.
    m.paymentFindMany.mockResolvedValue([
      { id: 'p1', metadata: { needsReview: { reason: 'amount mismatch' } } },
      { id: 'p2', metadata: null },
    ]);

    const res = await get('review');

    expect(res.status).toBe(200);
    const where = m.paymentFindMany.mock.calls[0][0].where;
    expect(where.metadata.path).toEqual(['needsReview']);
    expect(where.metadata.not).toEqual(Prisma.DbNull);
    expect((await res.json()).count).toBe(2);
  });

  it('still answers 400 for a state it does not know', async () => {
    const res = await get('nonsense');
    expect(res.status).toBe(400);
    expect(m.paymentFindMany).not.toHaveBeenCalled();
  });
});
