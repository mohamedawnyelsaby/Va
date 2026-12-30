// @vitest-environment node
//
// A transaction arriving for a payment we already cancelled.
//
// The reconcile sweep returns early for a payment whose row is terminal
// (cancelled or failed) - correctly, because our record can never complete it.
// But if Pi reports a transaction on that payment, money moved against a booking
// we have already released: nobody is told, and the sweep keeps returning the
// same "cancelled" answer every day. It is flagged for a human now.
import { describe, it, expect, vi, beforeEach } from 'vitest';

const m = vi.hoisted(() => ({
  paymentFindUnique: vi.fn(),
  paymentUpdate: vi.fn(),
  cancelPayment: vi.fn(),
  completePayment: vi.fn(),
  getPayment: vi.fn(),
  executeRaw: vi.fn(),
  tx: { payment: { updateMany: vi.fn() }, paymentEvent: { create: vi.fn() } },
}));

vi.mock('@/lib/db', () => ({
  TX_MAX_WAIT_MS: 10_000,
  TX_TIMEOUT_MS: 15_000,
  prisma: {
    $transaction: (fn: (t: typeof m.tx) => unknown) => fn(m.tx),
    payment: { findUnique: m.paymentFindUnique, update: m.paymentUpdate },
    // The review marker is an atomic metadata merge (PAY-14).
    $executeRaw: m.executeRaw,
  },
}));
vi.mock('@/lib/logger', () => ({ logger: { log: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock('@/lib/monitoring/sentry', () => ({ captureException: vi.fn() }));
vi.mock('@/lib/pi-network/platform-api', () => ({
  cancelPayment: m.cancelPayment,
  completePayment: m.completePayment,
  getPayment: m.getPayment,
}));
vi.mock('@/lib/payments/finalize', () => ({ finalizePayment: vi.fn() }));

import { reconcilePiPayment, REVIEW_REASON } from '@/lib/payments/reconcile';

const cancelled = {
  id: 'pay1',
  bookingId: 'b1',
  status: 'cancelled',
  amount: 31.4,
  piPaymentId: 'pi_1',
  updatedAt: new Date(),
};

beforeEach(() => {
  vi.clearAllMocks();
  m.cancelPayment.mockResolvedValue(undefined);
  m.paymentFindUnique.mockResolvedValue({ metadata: {} });
  m.paymentUpdate.mockResolvedValue({});
  m.executeRaw.mockResolvedValue(1);
  m.tx.payment.updateMany.mockResolvedValue({ count: 1 });
  m.tx.paymentEvent.create.mockResolvedValue({});
});

describe('a transaction on a payment we cancelled', () => {
  it('flags it for admin review instead of returning quietly', async () => {
    const result = await reconcilePiPayment({
      payment: cancelled as never,
      piPayment: {
        identifier: 'pi_1',
        user_uid: 'uid1',
        amount: 31.4,
        memo: 'Va Travel',
        metadata: { paymentId: 'pay1' },
        direction: 'user_to_app',
        status: { developer_approved: true, developer_completed: false, cancelled: false, user_cancelled: false },
        transaction: { verified: true, txid: 'tx_late' },
      } as never,
      piPaymentId: 'pi_1',
      requestId: 'r1',
      source: 'reconcile',
    });

    expect(result.resolved).toBe('cancelled');
    expect(m.executeRaw).toHaveBeenCalled();
    expect(JSON.stringify(m.executeRaw.mock.calls)).toContain(REVIEW_REASON.transactionUnverified);
    // A cancelled payment carrying a transaction is never cancelled on Pi here:
    // that may be money that moved.
    expect(m.cancelPayment).not.toHaveBeenCalled();
  });
});
