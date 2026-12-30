// @vitest-environment node
//
// The cashback is reversed when the refund is actually recorded, not when it is
// asked for: a request that is later refused must not take the credit, and the
// reversal must happen once however many times the refund is recorded (PAY-15).
import { describe, it, expect, vi, beforeEach } from 'vitest';

const m = vi.hoisted(() => ({
  paymentFindUnique: vi.fn(),
  paymentFindFirst: vi.fn(),
  updateMany: vi.fn(),
  eventCreate: vi.fn(),
  auditCreate: vi.fn(),
  bookingUpdateMany: vi.fn(),
  userFindUnique: vi.fn(),
  userUpdate: vi.fn(),
  executeRaw: vi.fn(),
}));

vi.mock('@/lib/logger', () => ({ logger: { log: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock('@/lib/db', () => {
  const tx = {
    payment: { updateMany: m.updateMany, findUnique: m.paymentFindUnique },
    paymentEvent: { create: m.eventCreate },
    booking: { updateMany: m.bookingUpdateMany },
    user: { findUnique: m.userFindUnique, update: m.userUpdate },
    $executeRaw: m.executeRaw,
  };
  return {
    TX_MAX_WAIT_MS: 10_000,
    TX_TIMEOUT_MS: 15_000,
    prisma: {
      $transaction: (fn: (t: typeof tx) => unknown) => fn(tx),
      payment: { findUnique: m.paymentFindUnique, findFirst: m.paymentFindFirst, updateMany: m.updateMany },
      paymentEvent: { create: m.eventCreate },
      auditLog: { create: m.auditCreate },
    },
  };
});
vi.mock('@/lib/pi-network/a2u', () => ({
  sendA2UPayment: vi.fn(),
  A2UPostSubmitError: class extends Error {},
}));

import { markRefundedManually } from '@/lib/payments/refund';

const eligible = {
  id: 'p1',
  userId: 'u1',
  bookingId: 'b1',
  status: 'completed',
  amount: 10,
  piTxid: 'tx1',
  refundRequestedAt: new Date(),
  refundProcessingAt: null,
  refundedAt: null,
  metadata: { cashback: 0.2 },
  user: { piWalletId: 'pi-uid' },
  booking: { bookingCode: 'C1' },
};

beforeEach(() => {
  vi.clearAllMocks();
  m.paymentFindUnique.mockResolvedValue(eligible);
  m.paymentFindFirst.mockResolvedValue(null);
  m.updateMany.mockResolvedValue({ count: 1 });
  m.eventCreate.mockResolvedValue({});
  m.auditCreate.mockResolvedValue({});
  m.bookingUpdateMany.mockResolvedValue({ count: 1 });
  m.userFindUnique.mockResolvedValue({ piBalance: 0.5 });
  m.userUpdate.mockResolvedValue({});
  m.executeRaw.mockResolvedValue(1);
});

describe('the cashback reversal', () => {
  it('reverses the cashback once, when the refund is recorded', async () => {
    await markRefundedManually({ paymentId: 'p1', adminId: 'a1', amount: 10, txid: 'refund-tx-1' });

    expect(m.userUpdate).toHaveBeenCalledTimes(1);
    expect(m.userUpdate).toHaveBeenCalledWith({
      where: { id: 'u1' },
      data: { piBalance: { decrement: 0.2 } },
    });
    // The marker is written by the atomic merge, carrying only the new keys.
    const call = m.executeRaw.mock.calls[0] as unknown[];
    const payload = JSON.parse(call[1] as string) as Record<string, unknown>;
    expect(Object.keys(payload)).toEqual(['cashbackReversed', 'cashbackReversedAt']);
    expect(payload.cashbackReversed).toBe(0.2);
  });

  it('never drives the balance negative: reverses only what is left', async () => {
    m.userFindUnique.mockResolvedValue({ piBalance: 0.05 });

    await markRefundedManually({ paymentId: 'p1', adminId: 'a1', amount: 10, txid: 'refund-tx-3' });

    expect(m.userUpdate).toHaveBeenCalledWith({
      where: { id: 'u1' },
      data: { piBalance: { decrement: 0.05 } },
    });
  });

  it('never takes more than the balance, and records nothing taken when it is zero', async () => {
    m.userFindUnique.mockResolvedValue({ piBalance: 0 });

    await markRefundedManually({ paymentId: 'p1', adminId: 'a1', amount: 10, txid: 'refund-tx-2' });

    expect(m.userUpdate).not.toHaveBeenCalled();
    const payload = JSON.parse((m.executeRaw.mock.calls[0] as unknown[])[1] as string) as Record<string, unknown>;
    expect(payload.cashbackReversed).toBe(0);
  });
});
