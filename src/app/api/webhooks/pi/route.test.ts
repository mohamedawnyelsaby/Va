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
  auditDelete: vi.fn(),
  auditDeleteMany: vi.fn(),
  txExecuteRaw: vi.fn(),
  rawExecute: vi.fn(),
  transition: vi.fn(),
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
    auditLog: { findFirst: m.auditFindFirst, create: m.auditCreate, delete: m.auditDelete },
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
      // The review marker is one atomic SQL merge now (PAY-14).
      $executeRaw: m.rawExecute,
      booking: { updateMany: m.bookingUpdateMany },
      auditLog: { create: m.auditCreate, findFirst: m.auditFindFirst, deleteMany: m.auditDeleteMany },
    },
  };
});
vi.mock('@/lib/payments/finalize', () => ({ finalizePayment: m.finalize }));
// The cancel path moves the payment through the state machine (PAY-13); the
// transaction's payment methods are not what these cases are about.
vi.mock('@/lib/payments/state-machine', () => ({
  transitionPayment: m.transition,
}));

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
  m.rawExecute.mockResolvedValue(1);
  m.transition.mockResolvedValue(true);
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
    // The marker is one atomic SQL merge now (PAY-14), so it is asserted on the
    // statement rather than on a payment.update payload.
    expect(m.rawExecute).toHaveBeenCalledTimes(1);
    const payload = JSON.stringify(m.rawExecute.mock.calls[0].slice(1));
    expect(payload).toContain('webhook cancel ignored: a transaction is attached');
  });

  it('still cancels a payment with no transaction', async () => {
    const res = await POST(signed(cancelledEvent({})));

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.result.status).toBe('cancelled');

    // The payment moves through the state machine now (PAY-13), inside the same
    // transaction; the booking write below is what this case is really about.
    expect(m.transition).toHaveBeenCalledTimes(1);
    expect(m.transition.mock.calls[0][1]).toMatchObject({ to: 'cancelled', actor: 'webhook' });
    // The booking write happens inside the same transaction.
    expect(m.txBookingUpdateMany).toHaveBeenCalledWith({
      where: { id: 'b1', paymentStatus: { not: 'paid' } },
      data: { status: 'cancelled', paymentStatus: 'failed' },
    });
    expect(m.rawExecute).not.toHaveBeenCalled();
  });
});
