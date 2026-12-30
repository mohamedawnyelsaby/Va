// @vitest-environment node
//
// The Pi webhook is the one place where a single delivery can move a booking out
// from under a person who has already paid. These cases pin the rule that a
// payment carrying a transaction is never cancelled by a payment event.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import crypto from 'crypto';
import { NextRequest } from 'next/server';

const m = vi.hoisted(() => ({
  paymentFindFirst: vi.fn(),
  paymentFindUnique: vi.fn(),
  paymentUpdate: vi.fn(),
  bookingUpdateMany: vi.fn(),
  auditCreate: vi.fn(),
  txExecuteRaw: vi.fn(),
  auditFindFirst: vi.fn(),
  txPaymentUpdateMany: vi.fn(),
  txPaymentEventCreate: vi.fn(),
  txBookingUpdateMany: vi.fn(),
  finalize: vi.fn(),
}));

vi.mock('@/lib/logger', () => ({ logger: { log: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock('@/lib/db', () => {
  const tx = {
    // The duplicate guard (DATA-16) runs inside a transaction: it takes the
    // advisory lock and claims the event through tx.auditLog.
    $executeRaw: m.txExecuteRaw,
    auditLog: { findFirst: m.auditFindFirst, create: m.auditCreate },
    payment: { updateMany: m.txPaymentUpdateMany },
    paymentEvent: { create: m.txPaymentEventCreate },
    booking: { updateMany: m.txBookingUpdateMany },
  };
  return {
    TX_MAX_WAIT_MS: 10_000,
    TX_TIMEOUT_MS: 15_000,
    prisma: {
      $transaction: (fn: (t: typeof tx) => unknown) => fn(tx),
      payment: { findFirst: m.paymentFindFirst, findUnique: m.paymentFindUnique, update: m.paymentUpdate },
      booking: { updateMany: m.bookingUpdateMany },
      auditLog: { create: m.auditCreate, findFirst: m.auditFindFirst },
    },
  };
});
vi.mock('@/lib/payments/finalize', () => ({ finalizePayment: m.finalize }));

import { POST } from '@/app/api/webhooks/pi/route';

const SECRET = 'ci-build-placeholder';

const signed = (payload: unknown) => {
  const body = JSON.stringify(payload);
  const timestamp = String(Date.now());
  const signature = crypto.createHmac('sha256', SECRET).update(`${timestamp}.${body}`).digest('hex');
  return new NextRequest('http://localhost/api/webhooks/pi', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-pi-signature': signature, 'x-pi-timestamp': timestamp },
    body,
  });
};

const cancelledEvent = (payment: Record<string, unknown>) => ({
  event: 'payment_cancelled',
  payment: { identifier: 'pi_1', amount: 31.4, ...payment },
});

beforeEach(() => {
  vi.clearAllMocks();
  process.env.PI_SECRET_KEY = SECRET;
  m.auditFindFirst.mockResolvedValue(null);
  m.auditCreate.mockResolvedValue({});
  m.paymentFindFirst.mockResolvedValue({ id: 'p1', bookingId: 'b1' });
  m.paymentFindUnique.mockResolvedValue({ metadata: {} });
  m.paymentUpdate.mockResolvedValue({});
  m.bookingUpdateMany.mockResolvedValue({ count: 1 });
  m.txPaymentUpdateMany.mockResolvedValue({ count: 1 });
  m.txPaymentEventCreate.mockResolvedValue({});
  m.txBookingUpdateMany.mockResolvedValue({ count: 1 });
});

describe('POST /api/webhooks/pi — a payment event never cancels money that moved', () => {
  it('does not cancel a booking whose Pi payment carries a transaction', async () => {
    const res = await POST(
      signed(cancelledEvent({ transaction: { txid: 'abc', verified: true } }))
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.result.status).toBe('flagged');

    // Nothing was cancelled: not on our record, not on the booking.
    expect(m.txPaymentUpdateMany).not.toHaveBeenCalled();
    expect(m.bookingUpdateMany).not.toHaveBeenCalled();
    expect(m.txBookingUpdateMany).not.toHaveBeenCalled();

    // A human is told about it instead.
    const marker = m.paymentUpdate.mock.calls[0]?.[0]?.data?.metadata?.needsReview;
    expect(marker?.reason).toBe('webhook cancel ignored: a transaction is attached');
  });

  it('still cancels a payment with no transaction', async () => {
    const res = await POST(signed(cancelledEvent({})));

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.result.status).toBe('cancelled');

    expect(m.txPaymentUpdateMany).toHaveBeenCalledTimes(1);
    // The booking write happens inside the same transaction.
    expect(m.txBookingUpdateMany).toHaveBeenCalledWith({
      where: { id: 'b1', paymentStatus: { not: 'paid' } },
      data: { status: 'cancelled', paymentStatus: 'failed' },
    });
    expect(m.paymentUpdate).not.toHaveBeenCalled();
  });
});
