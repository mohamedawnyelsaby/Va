// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { NextRequest } from 'next/server';

const m = vi.hoisted(() => ({
  getPayment: vi.fn(),
  cancelPayment: vi.fn(),
  completePayment: vi.fn(),
  finalizePayment: vi.fn(),
  paymentFindFirst: vi.fn(),
  paymentUpdateMany: vi.fn(),
  bookingUpdateMany: vi.fn(),
  userFindUnique: vi.fn(),
  paymentFindUnique: vi.fn(),
  paymentUpdate: vi.fn(),
  rawExecute: vi.fn(),
}));

vi.mock('@/lib/rate-limit', () => ({ checkRateLimit: vi.fn().mockResolvedValue(null) }));
vi.mock('@/lib/auth/guards', () => ({
  requireUser: vi.fn().mockResolvedValue({ userId: 'u1' }),
}));
vi.mock('@/lib/monitoring/sentry', () => ({ captureException: vi.fn() }));
vi.mock('@/lib/pi-network/platform-api', () => ({
  getPayment: m.getPayment,
  cancelPayment: m.cancelPayment,
  completePayment: m.completePayment,
}));
vi.mock('@/lib/payments/finalize', () => ({ finalizePayment: m.finalizePayment }));
vi.mock('@/lib/db', () => ({
  TX_MAX_WAIT_MS: 10_000,
  TX_TIMEOUT_MS: 15_000,
  prisma: {
      $executeRaw: m.rawExecute,
    payment: {
      findFirst: m.paymentFindFirst,
      findUnique: m.paymentFindUnique,
      update: m.paymentUpdate,
      updateMany: m.paymentUpdateMany,
    },
    booking: { updateMany: m.bookingUpdateMany },
    user: { findUnique: m.userFindUnique },
  },
}));

import { POST } from '@/app/api/payments/pi/recover/route';

const PI_ID = 'pi_payment_123456';
const call = () =>
  POST(
    new Request('http://localhost/api/payments/pi/recover', {
      method: 'POST',
      body: JSON.stringify({ piPaymentId: PI_ID }),
    }) as unknown as NextRequest
  );

const ourPayment = {
  id: 'pay_1',
  userId: 'u1',
  bookingId: 'b1',
  status: 'approved',
  amount: 10,
  piPaymentId: PI_ID,
};

const piPayment = (over: Record<string, unknown> = {}) => ({
  identifier: PI_ID,
  user_uid: 'pi_uid_1',
  amount: 10,
  direction: 'user_to_app',
  metadata: { paymentId: 'pay_1' },
  status: { developer_approved: true, developer_completed: false, cancelled: false, user_cancelled: false },
  transaction: { txid: 'tx_1', verified: true },
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  m.paymentFindFirst.mockResolvedValue(ourPayment);
  m.getPayment.mockResolvedValue(piPayment());
  m.completePayment.mockResolvedValue(undefined);
  m.finalizePayment.mockResolvedValue({ finalized: true, cashback: 0.2 });
  m.userFindUnique.mockResolvedValue({ piWalletId: 'pi_uid_1' });
  m.paymentFindUnique.mockResolvedValue({ metadata: {} });
  m.paymentUpdate.mockResolvedValue({});
  m.rawExecute.mockResolvedValue(1);
});

describe('POST /api/payments/pi/recover — finalize path', () => {
  it('finalizes when Pi\'s record matches ours', async () => {
    const res = await call();
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.resolved).toBe('finalized');
    expect(m.finalizePayment).toHaveBeenCalledTimes(1);
  });

  it('refuses when the Pi amount differs from our payment amount', async () => {
    m.getPayment.mockResolvedValue(piPayment({ amount: 0.0001 }));
    const res = await call();
    expect(res.status).toBe(409);
    expect(m.finalizePayment).not.toHaveBeenCalled();
  });

  it('refuses when Pi\'s metadata points at a different internal payment', async () => {
    m.getPayment.mockResolvedValue(piPayment({ metadata: { paymentId: 'someone_elses' } }));
    m.paymentFindFirst.mockResolvedValue({ ...ourPayment, id: 'pay_1' });
    const res = await call();
    expect(res.status).toBe(409);
    expect(m.finalizePayment).not.toHaveBeenCalled();
  });

  it('refuses when our payment was never linked to this Pi payment', async () => {
    m.paymentFindFirst.mockResolvedValue({ ...ourPayment, piPaymentId: null });
    const res = await call();
    expect(res.status).toBe(409);
    expect(m.finalizePayment).not.toHaveBeenCalled();
  });

  it('refuses an app-to-user payment', async () => {
    m.getPayment.mockResolvedValue(piPayment({ direction: 'app_to_user' }));
    const res = await call();
    expect(res.status).toBe(409);
    expect(m.finalizePayment).not.toHaveBeenCalled();
  });
});

describe('POST /api/payments/pi/recover — closing the payment on Pi', () => {
  it('completes the payment on Pi BEFORE persisting it (same order as /complete)', async () => {
    await call();
    expect(m.completePayment).toHaveBeenCalledWith(PI_ID, 'tx_1');
    expect(m.completePayment.mock.invocationCallOrder[0]).toBeLessThan(
      m.finalizePayment.mock.invocationCallOrder[0]
    );
  });

  it('skips the Pi call when Pi already has it completed', async () => {
    m.getPayment.mockResolvedValue(
      piPayment({
        status: { developer_approved: true, developer_completed: true, cancelled: false, user_cancelled: false },
      })
    );
    await call();
    expect(m.completePayment).not.toHaveBeenCalled();
    expect(m.finalizePayment).toHaveBeenCalledTimes(1);
  });

  it('answers 502 and persists NOTHING when Pi rejects the completion', async () => {
    m.completePayment.mockRejectedValue(new Error('pi down'));
    // the re-check also shows it is not completed on Pi
    const res = await call();
    expect(res.status).toBe(502);
    expect(m.finalizePayment).not.toHaveBeenCalled();
  });

  it('still persists when the Pi call errored but Pi did record the completion', async () => {
    m.completePayment.mockRejectedValue(new Error('timeout'));
    m.getPayment
      .mockResolvedValueOnce(piPayment())
      .mockResolvedValueOnce(
        piPayment({
          status: { developer_approved: true, developer_completed: true, cancelled: false, user_cancelled: false },
        })
      );
    const res = await call();
    expect(res.status).toBe(200);
    expect(m.finalizePayment).toHaveBeenCalledTimes(1);
  });

  it('heals a payment that is completed here but still open on Pi', async () => {
    m.paymentFindFirst.mockResolvedValue({ ...ourPayment, status: 'completed' });
    const res = await call();
    expect((await res.json()).resolved).toBe('already_completed');
    expect(m.completePayment).toHaveBeenCalledWith(PI_ID, 'tx_1');
    expect(m.finalizePayment).not.toHaveBeenCalled();
  });

  it('does not touch Pi for an already-completed payment Pi has also closed', async () => {
    m.paymentFindFirst.mockResolvedValue({ ...ourPayment, status: 'completed' });
    m.getPayment.mockResolvedValue(
      piPayment({
        status: { developer_approved: true, developer_completed: true, cancelled: false, user_cancelled: false },
      })
    );
    await call();
    expect(m.completePayment).not.toHaveBeenCalled();
  });
});

describe('POST /api/payments/pi/recover — orphaned Pi payments', () => {
  beforeEach(() => {
    m.paymentFindFirst.mockResolvedValue(null);
    m.getPayment.mockResolvedValue(
      piPayment({ transaction: undefined, status: { developer_approved: false } })
    );
  });

  it('cancels an orphan that belongs to the caller\'s own Pi account', async () => {
    const res = await call();
    expect((await res.json()).resolved).toBe('orphaned');
    expect(m.cancelPayment).toHaveBeenCalledWith(PI_ID);
  });

  it('does NOT cancel a Pi payment that belongs to someone else', async () => {
    m.getPayment.mockResolvedValue(
      piPayment({
        user_uid: 'a_different_pi_user',
        transaction: undefined,
        status: { developer_approved: false },
      })
    );
    const res = await call();
    expect(res.status).toBe(200);
    expect(m.cancelPayment).not.toHaveBeenCalled();
  });

  it('does not cancel anything for a caller with no Pi account', async () => {
    m.userFindUnique.mockResolvedValue({ piWalletId: null });
    await call();
    expect(m.cancelPayment).not.toHaveBeenCalled();
  });
});

describe('POST /api/payments/pi/recover — a Pi payment that carries a transaction', () => {
  it('refuses to cancel a Pi payment that carries a transaction', async () => {
    // Pi holds a payment of the caller's with a transaction on it, and the only
    // internal record of it belongs to another account.
    m.paymentFindFirst.mockResolvedValue({ id: 'pay_2', userId: 'u2', piPaymentId: PI_ID });
    m.getPayment.mockResolvedValue(piPayment({ transaction: { txid: 'tx_1', verified: true } }));

    const res = await call();

    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe(
      'This Pi payment carries a transaction. Verify it on Pi before cancelling.'
    );
    expect(m.cancelPayment).not.toHaveBeenCalled();
    // The linked record is flagged so a human can match the two up.
    expect(JSON.stringify(m.rawExecute.mock.calls[0]?.slice(1))).toContain(
      'carries a transaction'
    );
  });

  it('cancels a genuinely orphaned payment', async () => {
    m.paymentFindFirst.mockResolvedValue(null);
    m.getPayment.mockResolvedValue(
      piPayment({ transaction: undefined, status: { developer_approved: false } })
    );

    const res = await call();

    expect(res.status).toBe(200);
    expect((await res.json()).resolved).toBe('orphaned');
    expect(m.cancelPayment).toHaveBeenCalledWith(PI_ID);
  });
});
