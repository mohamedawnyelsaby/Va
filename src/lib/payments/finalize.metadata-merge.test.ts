// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';

const tx = vi.hoisted(() => ({
  payment: { findFirst: vi.fn(), findUnique: vi.fn(), updateMany: vi.fn(), update: vi.fn() },
  paymentEvent: { create: vi.fn() },
  booking: { update: vi.fn() },
  user: { update: vi.fn() },
  $executeRaw: vi.fn(),
}));

vi.mock('@/lib/db', () => ({
  TX_MAX_WAIT_MS: 10_000,
  TX_TIMEOUT_MS: 15_000,
  prisma: { $transaction: (fn: (t: typeof tx) => unknown) => fn(tx) },
}));

import { finalizePayment } from '@/lib/payments/finalize';

const params = {
  paymentId: 'pay_1',
  txid: 'tx_abc',
  requestId: 'req_1',
  allowedFrom: ['approved'],
  source: 'client' as const,
};

beforeEach(() => {
  vi.clearAllMocks();
  tx.payment.findFirst.mockResolvedValue(null);
  tx.payment.findUnique.mockResolvedValue({
    id: 'pay_1',
    userId: 'u1',
    bookingId: 'b1',
    amount: 10,
    metadata: { memo: 'm', needsReview: { reason: 'amount mismatch', since: '2026-12-01T00:00:00.000Z' } },
  });
  tx.payment.updateMany.mockResolvedValue({ count: 1 });
  tx.$executeRaw.mockResolvedValue(1);
});

describe('finalizePayment — metadata', () => {
  it('merges metadata instead of overwriting it', async () => {
    const res = await finalizePayment(params);
    expect(res).toEqual({ finalized: true, cashback: 0 });

    // Exactly one write touches metadata, and it is the atomic merge.
    expect(tx.$executeRaw).toHaveBeenCalledTimes(1);
    const call = tx.$executeRaw.mock.calls[0];
    const sql = (call[0] as TemplateStringsArray).join('?');
    expect(sql).toContain('UPDATE "Payment"');
    expect(sql).toContain('COALESCE(metadata');
    expect(sql).toContain('||');
    expect(sql).toContain('WHERE id =');

    // The JSON parameter carries only the new keys: no spread of the row's
    // metadata, so a marker written by someone else survives.
    const payload = JSON.parse(call[1] as string);
    expect(Object.keys(payload).sort()).toEqual(
      ['cashback', 'completedAt', 'completedVia', 'requestId', 'txid'].sort()
    );
    expect(payload.txid).toBe('tx_abc');
    expect(payload.requestId).toBe('req_1');
    expect(payload.completedVia).toBe('client');
    expect(payload.cashback).toBe(0);
    expect(call[2]).toBe('pay_1');

    // No read-spread-write anywhere in the transaction.
    for (const updateCall of tx.payment.update.mock.calls) {
      expect(updateCall[0].data).not.toHaveProperty('metadata');
    }
  });
});
