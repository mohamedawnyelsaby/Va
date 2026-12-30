// @vitest-environment node
//
// An unverified transaction is not money that moved. The webhook and the
// reconciler already refuse one; this route used to accept any txid Pi listed
// on the payment, so a txid Pi had not verified could mark a booking paid.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { NextRequest } from 'next/server';

const m = vi.hoisted(() => ({
  requireUser: vi.fn(),
  paymentFindUnique: vi.fn(),
  userFindUnique: vi.fn(),
  getPayment: vi.fn(),
  completePayment: vi.fn(),
  finalizePayment: vi.fn(),
  captureException: vi.fn(),
}));

vi.mock('@/lib/logger', () => ({ logger: { log: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock('@/lib/rate-limit', () => ({ checkRateLimit: vi.fn().mockResolvedValue(null) }));
vi.mock('@/lib/auth/guards', () => ({ requireUser: m.requireUser }));
vi.mock('@/lib/monitoring/sentry', () => ({ captureException: m.captureException }));
vi.mock('@/lib/db', () => ({
  TX_MAX_WAIT_MS: 10_000, TX_TIMEOUT_MS: 15_000, prisma: {
    payment: { findUnique: m.paymentFindUnique },
    user: { findUnique: m.userFindUnique },
  },
}));
vi.mock('@/lib/pi-network/platform-api', () => ({
  getPayment: m.getPayment,
  completePayment: m.completePayment,
  validateMemo: () => true,
  validatePaymentAmount: () => true,
}));
vi.mock('@/lib/payments/finalize', () => ({ finalizePayment: m.finalizePayment }));

import { POST } from '@/app/api/payments/pi/complete/route';

const post = (body: unknown) =>
  POST(
    new Request('http://localhost/api/payments/pi/complete', {
      method: 'POST',
      body: JSON.stringify(body),
    }) as unknown as NextRequest
  );

const approvedPayment = {
  id: 'p1',
  userId: 'u1',
  bookingId: 'b1',
  status: 'approved',
  piPaymentId: 'pi-payment-123',
  amount: 10,
  piTxid: null,
};

/** What Pi returns: right amount, right reference, approved, txid matches, but not verified. */
const piAnswer = (verified: boolean) => ({
  amount: 10,
  metadata: { paymentId: 'p1' },
  user_uid: 'pi-uid',
  status: { developer_approved: true, developer_completed: false },
  transaction: { txid: 'tx-1', verified },
});

beforeEach(() => {
  vi.clearAllMocks();
  m.requireUser.mockResolvedValue({ userId: 'u1' });
  m.paymentFindUnique.mockResolvedValue(approvedPayment);
  m.userFindUnique.mockResolvedValue({ piWalletId: 'pi-uid' });
  m.getPayment.mockResolvedValue(piAnswer(false));
  m.completePayment.mockResolvedValue(undefined);
  m.finalizePayment.mockResolvedValue({ finalized: true });
});

describe('POST /api/payments/pi/complete — transaction verification', () => {
  it('refuses a txid Pi has not verified, and marks nothing paid', async () => {
    const res = await post({ paymentId: 'p1', txid: 'tx-1' });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe('Payment verification failed');
    expect(m.finalizePayment).not.toHaveBeenCalled();
    expect(m.completePayment).not.toHaveBeenCalled();
  });

  it('still completes a payment whose transaction Pi has verified', async () => {
    m.getPayment.mockResolvedValue(piAnswer(true));
    const res = await post({ paymentId: 'p1', txid: 'tx-1' });
    expect(res.status).toBe(200);
    expect(m.finalizePayment).toHaveBeenCalledTimes(1);
    expect(m.finalizePayment.mock.calls[0][0]).toMatchObject({ paymentId: 'p1', txid: 'tx-1' });
  });
});
