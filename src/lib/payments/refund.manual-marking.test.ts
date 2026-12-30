// @vitest-environment node
//
// PAY-3 (A5): what a human is allowed to do to a refund by hand.
//
// The admin screen used to accept a manual "mark refunded" at any time, with the
// claim (refundProcessingAt) forced to null before the eligibility check, so a
// send that had already claimed the refund could be marked by hand at the same
// moment. The rules below are the brief's table, one case each:
//
//   no claim                                         -> allow
//   claim + REFUND SENT ON-CHAIN / RESULT UNKNOWN    -> allow, txid must match
//   claim, no such event, younger than 15 minutes    -> 409
//   claim, no such event, 15 minutes or older        -> allow
//
// plus the two mismatches (amount, txid) and the race: the marking transaction
// requires that the claim it read is still the claim in the row.
import { describe, it, expect, vi, beforeEach } from 'vitest';

const m = vi.hoisted(() => ({
  findUnique: vi.fn(),
  findFirst: vi.fn(),
  updateMany: vi.fn(),
  eventFindMany: vi.fn(),
  eventCreate: vi.fn(),
  auditCreate: vi.fn(),
  bookingUpdateMany: vi.fn(),
  executeRaw: vi.fn(),
  transition: vi.fn(),
}));

vi.mock('@/lib/logger', () => ({ logger: { log: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock('@/lib/db', () => {
  const tx = {
    payment: { updateMany: m.updateMany, findUnique: vi.fn().mockResolvedValue(null) },
    paymentEvent: { create: m.eventCreate },
    booking: { updateMany: m.bookingUpdateMany },
    $executeRaw: m.executeRaw,
    user: { findUnique: vi.fn().mockResolvedValue({ id: 'u1', cashbackBalance: 0 }), update: vi.fn() },
  };
  return {
    TX_MAX_WAIT_MS: 10_000,
    TX_TIMEOUT_MS: 15_000,
    prisma: {
      $transaction: (fn: (t: typeof tx) => unknown) => fn(tx),
      payment: { findUnique: m.findUnique, findFirst: m.findFirst, updateMany: m.updateMany },
      paymentEvent: { findMany: m.eventFindMany, create: m.eventCreate },
      auditLog: { create: m.auditCreate },
    },
  };
});
vi.mock('@/lib/payments/state-machine', () => ({ transitionPayment: m.transition }));
vi.mock('@/lib/pi-network/a2u', async () => {
  class A2UPostSubmitError extends Error {
    constructor(message: string, public identifier: string, public txid: string) {
      super(message);
    }
  }
  return { sendA2UPayment: vi.fn(), A2UPostSubmitError };
});

import { markRefundedManually } from '@/lib/payments/refund';

const MINUTE = 60 * 1000;

const payment = (over: Record<string, unknown> = {}) => ({
  id: 'p1',
  userId: 'u1',
  bookingId: 'b1',
  status: 'completed',
  amount: 10,
  piTxid: 'tx1',
  refundRequestedAt: new Date(),
  refundProcessingAt: null as Date | null,
  refundedAt: null,
  user: { piWalletId: 'pi-uid' },
  booking: { bookingCode: 'C1' },
  ...over,
});

const mark = (over: Record<string, unknown> = {}) =>
  markRefundedManually({
    paymentId: 'p1',
    adminId: 'admin1',
    txid: 'manual-tx-0001',
    amount: 10,
    ...over,
  } as never);

beforeEach(() => {
  vi.clearAllMocks();
  m.findUnique.mockResolvedValue(payment());
  m.findFirst.mockResolvedValue(null);
  m.updateMany.mockResolvedValue({ count: 1 });
  m.eventFindMany.mockResolvedValue([]);
  m.eventCreate.mockResolvedValue({});
  m.auditCreate.mockResolvedValue({});
  m.bookingUpdateMany.mockResolvedValue({ count: 1 });
  m.executeRaw.mockResolvedValue(1);
  m.transition.mockResolvedValue(true);
});

describe('a refund with no claim', () => {
  it('can be marked by hand', async () => {
    const out = await mark();

    expect(out).toMatchObject({ paymentId: 'p1', status: 'refunded', txid: 'manual-tx-0001' });
    expect(m.transition).toHaveBeenCalledTimes(1);
  });
});

describe('a refund that a send has claimed', () => {
  const claimed = () => payment({ refundProcessingAt: new Date(Date.now() - 2 * MINUTE) });

  it('can be marked when the send recorded REFUND SENT ON-CHAIN with the same txid', async () => {
    m.findUnique.mockResolvedValue(claimed());
    m.eventFindMany.mockResolvedValue([
      { reason: 'REFUND SEND STARTED', createdAt: new Date(Date.now() - 3 * MINUTE), metadata: {} },
      {
        reason: 'REFUND SENT ON-CHAIN but the local record could not be closed.',
        createdAt: new Date(Date.now() - 2 * MINUTE),
        metadata: { txid: 'manual-tx-0001' },
      },
    ]);

    const out = await mark();

    expect(out.status).toBe('refunded');
    expect(m.transition).toHaveBeenCalledTimes(1);
  });

  it('refuses when that recorded txid is a different one', async () => {
    m.findUnique.mockResolvedValue(claimed());
    m.eventFindMany.mockResolvedValue([
      { reason: 'REFUND SEND STARTED', createdAt: new Date(Date.now() - 3 * MINUTE), metadata: {} },
      {
        reason: 'REFUND SENT ON-CHAIN but the local record could not be closed.',
        createdAt: new Date(Date.now() - 2 * MINUTE),
        metadata: { txid: 'some-other-tx' },
      },
    ]);

    await expect(mark()).rejects.toMatchObject({ status: 409 });
    expect(m.transition).not.toHaveBeenCalled();
  });

  it('can be marked when the send result is unknown, after checking on Pi', async () => {
    m.findUnique.mockResolvedValue(claimed());
    m.eventFindMany.mockResolvedValue([
      { reason: 'REFUND SEND STARTED', createdAt: new Date(Date.now() - 3 * MINUTE), metadata: {} },
      {
        reason: 'REFUND SEND RESULT UNKNOWN, verify on Pi before closing.',
        createdAt: new Date(Date.now() - 2 * MINUTE),
        metadata: {},
      },
    ]);

    const out = await mark();

    expect(out.status).toBe('refunded');
  });

  it('is refused while the claim is younger than 15 minutes and nothing was recorded', async () => {
    m.findUnique.mockResolvedValue(payment({ refundProcessingAt: new Date(Date.now() - 2 * MINUTE) }));
    m.eventFindMany.mockResolvedValue([
      { reason: 'REFUND SEND STARTED', createdAt: new Date(Date.now() - 2 * MINUTE), metadata: {} },
    ]);

    await expect(mark()).rejects.toMatchObject({ status: 409 });
    expect(m.transition).not.toHaveBeenCalled();
    expect(m.auditCreate).not.toHaveBeenCalled();
  });

  it('can be marked once the claim is 15 minutes old and nothing was recorded', async () => {
    m.findUnique.mockResolvedValue(payment({ refundProcessingAt: new Date(Date.now() - 16 * MINUTE) }));
    m.eventFindMany.mockResolvedValue([
      { reason: 'REFUND SEND STARTED', createdAt: new Date(Date.now() - 16 * MINUTE), metadata: {} },
    ]);

    const out = await mark();

    expect(out.status).toBe('refunded');
    // The claim age is part of the record: a human closed a refund whose send
    // never reported back, and the record has to say how long it waited.
    const audit = m.auditCreate.mock.calls.at(-1)?.[0]?.data;
    expect(audit?.action).toBe('refund_marked_manual');
    expect(audit?.changes).toContain('claimAgeMs');
  });
});

describe('the amount', () => {
  it('is required', async () => {
    await expect(
      markRefundedManually({ paymentId: 'p1', adminId: 'admin1', txid: 'manual-tx-0001' } as never)
    ).rejects.toMatchObject({ status: 400 });
    expect(m.transition).not.toHaveBeenCalled();
  });

  it('must equal the payment amount, and a mismatch changes nothing', async () => {
    await expect(mark({ amount: 9.99 })).rejects.toMatchObject({ status: 409 });

    expect(m.transition).not.toHaveBeenCalled();
    const audit = m.auditCreate.mock.calls.at(-1)?.[0]?.data;
    expect(audit?.action).toBe('refund_manual_mismatch');
    expect(audit?.changes).toContain('9.99');
  });

  it('is compared within 1e-6', async () => {
    const out = await mark({ amount: 10 + 5e-7 });

    expect(out.status).toBe('refunded');
  });
});

describe('the race', () => {
  it('refuses when the claim changed between the read and the marking transaction', async () => {
    // A send claimed the refund after this request read the row: the guard
    // update matches nothing, and nothing is marked.
    m.findUnique.mockResolvedValue(payment({ refundProcessingAt: null }));
    m.updateMany.mockResolvedValue({ count: 0 });

    await expect(mark()).rejects.toMatchObject({ status: 409 });
    expect(m.transition).not.toHaveBeenCalled();
  });
});
