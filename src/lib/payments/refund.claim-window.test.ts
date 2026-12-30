// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const m = vi.hoisted(() => ({
  findUnique: vi.fn(),
  findFirst: vi.fn(),
  updateMany: vi.fn(),
  eventCreate: vi.fn(),
  auditCreate: vi.fn(),
  bookingUpdateMany: vi.fn(),
  sendA2U: vi.fn(),
}));

vi.mock('@/lib/logger', () => ({ logger: { log: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock('@/lib/db', () => {
  const tx = {
    payment: { updateMany: m.updateMany, findUnique: vi.fn().mockResolvedValue(null) },
    paymentEvent: { create: m.eventCreate },
    booking: { updateMany: m.bookingUpdateMany },
    // The cashback marker is one atomic SQL merge (PAY-15/PAY-14).
    $executeRaw: vi.fn().mockResolvedValue(1),
    user: { findUnique: vi.fn().mockResolvedValue({ id: 'u1', cashbackBalance: 0 }), update: vi.fn() },
  };
  return {
    TX_MAX_WAIT_MS: 10_000,
    TX_TIMEOUT_MS: 15_000,
    prisma: {
      $transaction: (fn: (t: typeof tx) => unknown) => fn(tx),
      payment: { findUnique: m.findUnique, findFirst: m.findFirst, updateMany: m.updateMany },
      paymentEvent: { create: m.eventCreate },
      auditLog: { create: m.auditCreate },
    },
  };
});
// The merged refund path moves the payment through the state machine (PAY-13);
// this file is about the claim window, so the transition itself is stubbed true.
vi.mock('@/lib/payments/state-machine', () => ({
  transitionPayment: vi.fn().mockResolvedValue(true),
}));
vi.mock('@/lib/pi-network/a2u', async () => {
  class A2UPostSubmitError extends Error {
    constructor(message: string, public identifier: string, public txid: string) {
      super(message);
    }
  }
  return { sendA2UPayment: m.sendA2U, A2UPostSubmitError };
});

import { processRefund } from '@/lib/payments/refund';

const eligible = {
  id: 'p1', userId: 'u1', bookingId: 'b1', status: 'completed', amount: 10, piTxid: 'tx1',
  refundRequestedAt: new Date(), refundProcessingAt: null, refundedAt: null,
  user: { piWalletId: 'pi-uid' }, booking: { bookingCode: 'C1' },
};

beforeEach(() => {
  vi.clearAllMocks();
  m.auditCreate.mockResolvedValue({});
  m.eventCreate.mockResolvedValue({});
  m.updateMany.mockResolvedValue({ count: 1 });
  m.findFirst.mockResolvedValue(null);
  m.findUnique.mockResolvedValue(eligible);
  process.env.REFUNDS_AUTO_SEND = 'true';
});
afterEach(() => Reflect.deleteProperty(process.env, 'REFUNDS_AUTO_SEND'));

const reasonOf = (i: number) => m.eventCreate.mock.calls[i]?.[0]?.data?.reason as string | undefined;

describe('processRefund — the claim window', () => {
  it('records the claim before the send so a stranded claim is visible', async () => {
    m.sendA2U.mockRejectedValue(new Error('boom'));

    await expect(processRefund({ paymentId: 'p1', adminId: 'a1' })).rejects.toMatchObject({ status: 502 });

    const startedIndex = m.eventCreate.mock.calls.findIndex((c) => c[0].data.reason === 'REFUND SEND STARTED');
    const failedIndex = m.eventCreate.mock.calls.findIndex(
      (c) => c[0].data.reason === 'REFUND SEND FAILED, claim released'
    );
    expect(startedIndex).toBeGreaterThan(-1);
    expect(failedIndex).toBeGreaterThan(-1);

    // The start is written before the money can move, the failure after it did not.
    expect(m.eventCreate.mock.invocationCallOrder[startedIndex]).toBeLessThan(
      m.sendA2U.mock.invocationCallOrder[0]
    );
    expect(m.eventCreate.mock.invocationCallOrder[failedIndex]).toBeGreaterThan(
      m.sendA2U.mock.invocationCallOrder[0]
    );

    // Both carry enough to find the payment again by hand.
    expect(m.eventCreate.mock.calls[startedIndex][0].data).toMatchObject({
      paymentId: 'p1',
      fromStatus: 'completed',
      toStatus: 'completed',
      actor: 'admin:a1',
      metadata: { amount: 10, bookingId: 'b1' },
    });
    expect(m.eventCreate.mock.calls[failedIndex][0].data.metadata.error).toContain('boom');

    // The claim is released, so the refund can be retried.
    expect(m.updateMany).toHaveBeenLastCalledWith({
      where: { id: 'p1', refundedAt: null },
      data: { refundProcessingAt: null },
    });
    expect(reasonOf(failedIndex)).toBe('REFUND SEND FAILED, claim released');
  });

  it('never stops the send when the claim event cannot be written', async () => {
    // Only the claim event fails: the write that records the refund itself has
    // to keep working, or the test would be about a different failure.
    m.eventCreate.mockImplementation(async ({ data }: { data: { reason?: string } }) => {
      if (data.reason === 'REFUND SEND STARTED') {throw new Error('db down');}
      return {};
    });
    m.sendA2U.mockResolvedValue({ txid: 'tx2', identifier: 'ident-2', network: 'Pi Network' });

    await expect(processRefund({ paymentId: 'p1', adminId: 'a1' })).resolves.toMatchObject({
      paymentId: 'p1',
      status: 'refunded',
      txid: 'tx2',
    });
    expect(m.sendA2U).toHaveBeenCalledTimes(1);
  });
});
