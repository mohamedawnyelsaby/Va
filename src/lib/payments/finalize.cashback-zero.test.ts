// @vitest-environment node
//
// The wallet balance is a number nothing can spend or pay out, and cashback is
// switched off. Writing an increment of 0 on every completed payment keeps a
// promise the app cannot keep the moment someone reads it (PAY-12).
import { describe, it, expect, vi, beforeEach } from 'vitest';

const tx = vi.hoisted(() => ({
  payment: { findFirst: vi.fn(), findUnique: vi.fn(), updateMany: vi.fn(), update: vi.fn() },
  paymentEvent: { create: vi.fn() },
  booking: { update: vi.fn() },
  user: { update: vi.fn() },
  $executeRaw: vi.fn(),
}));

vi.mock('@/lib/db', () => ({
  TX_MAX_WAIT_MS: 10_000, TX_TIMEOUT_MS: 15_000, prisma: { $transaction: (fn: (t: typeof tx) => unknown) => fn(tx) },
}));

import { finalizePayment } from '@/lib/payments/finalize';

beforeEach(() => {
  vi.clearAllMocks();
  tx.payment.findFirst.mockResolvedValue(null);
  tx.payment.findUnique.mockResolvedValue({
    id: 'pay_1',
    userId: 'u1',
    bookingId: 'b1',
    amount: 10,
    metadata: {},
  });
  tx.payment.updateMany.mockResolvedValue({ count: 1 });
  tx.$executeRaw.mockResolvedValue(1);
});

describe('finalizePayment with cashback disabled', () => {
  it('does not touch the balance while cashback is disabled', async () => {
    const res = await finalizePayment({
      paymentId: 'pay_1',
      txid: 'tx_1',
      requestId: 'r1',
      allowedFrom: ['approved'],
      source: 'client',
    });

    expect(res).toEqual({ finalized: true, cashback: 0 });
    expect(tx.user.update).not.toHaveBeenCalled();
  });
});
