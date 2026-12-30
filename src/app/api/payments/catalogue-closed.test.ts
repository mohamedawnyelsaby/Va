// @vitest-environment node
// While the catalogue is closed every property is template data, so no Pi may
// move for one: create, approve and complete all refuse. The refusal comes
// after the ownership checks, so it cannot be used to probe whose booking it is.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';

const m = vi.hoisted(() => ({
  bookingFindUnique: vi.fn(),
  paymentFindUnique: vi.fn(),
  paymentFindFirst: vi.fn(),
  paymentUpdateMany: vi.fn(),
  userFindUnique: vi.fn(),
  getPayment: vi.fn(),
  approvePayment: vi.fn(),
  cancelPayment: vi.fn(),
  completePayment: vi.fn(),
  createPayment: vi.fn(),
  transition: vi.fn(),
  finalize: vi.fn(),
}));

vi.mock('@/lib/db', () => ({
  TX_MAX_WAIT_MS: 10_000, TX_TIMEOUT_MS: 15_000, prisma: {
    booking: { findUnique: m.bookingFindUnique, updateMany: vi.fn() },
    payment: { findUnique: m.paymentFindUnique, findFirst: m.paymentFindFirst, updateMany: m.paymentUpdateMany, create: m.createPayment },
    user: { findUnique: m.userFindUnique },
    $transaction: async (fn: (tx: unknown) => unknown) =>
      fn({ payment: { updateMany: m.paymentUpdateMany, create: m.createPayment }, paymentEvent: { create: vi.fn() }, booking: { updateMany: vi.fn() } }),
  },
}));
vi.mock('@/lib/auth/guards', () => ({ requireUser: async () => ({ userId: 'u1' }) }));
vi.mock('@/lib/rate-limit', () => ({ checkRateLimit: async () => null }));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), log: vi.fn() } }));
vi.mock('@/lib/monitoring/sentry', () => ({ captureException: vi.fn(), captureMessage: vi.fn() }));
vi.mock('@/lib/pi-network/platform-api', () => ({
  getPayment: m.getPayment,
  approvePayment: m.approvePayment,
  cancelPayment: m.cancelPayment,
  completePayment: m.completePayment,
  createPayment: m.createPayment,
}));
vi.mock('@/lib/payments/state-machine', () => ({ transitionPayment: m.transition, isActiveStatus: () => false }));
vi.mock('@/lib/payments/finalize', () => ({ finalizePayment: m.finalize }));

import { POST as create } from '@/app/api/payments/pi/create/route';
import { POST as approve } from '@/app/api/payments/pi/approve/route';
import { POST as complete } from '@/app/api/payments/pi/complete/route';

const booking = (over: Record<string, unknown> = {}) => ({
  id: 'bk_1',
  userId: 'u1',
  status: 'pending',
  paymentStatus: 'unpaid',
  totalPrice: 100,
  currency: 'USD',
  itemName: 'Grand Paris Hotel',
  payments: [],
  ...over,
});

const payment = (over: Record<string, unknown> = {}) => ({
  id: 'pay_1',
  userId: 'u1',
  status: 'pending',
  amount: 31.4,
  piPaymentId: 'pi_payment_1234567890',
  bookingId: 'bk_1',
  metadata: {},
  booking: { status: 'pending', paymentStatus: 'unpaid' },
  ...over,
});

const post = (path: string, body: unknown) =>
  new NextRequest(`http://localhost${path}`, { method: 'POST', body: JSON.stringify(body) });

beforeEach(() => {
  vi.clearAllMocks();
  delete process.env.CATALOG_OPEN;
  m.bookingFindUnique.mockResolvedValue(booking());
  m.paymentFindUnique.mockResolvedValue(payment());
  m.paymentFindFirst.mockResolvedValue(null);
  m.getPayment.mockResolvedValue({
    identifier: 'pi_payment_1234567890',
    amount: 31.4,
    metadata: { paymentId: 'pay_1' },
    status: { developer_approved: true, developer_completed: false },
    transaction: { txid: 'tx_1', verified: true },
  });
});
afterEach(() => {
  delete process.env.CATALOG_OPEN;
});

describe('with the catalogue closed', () => {
  it('create refuses with 409 and never talks to Pi', async () => {
    const res = await create(post('/api/payments/pi/create', { bookingId: 'bk_1' }));
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/closed until real listings/i);
    expect(m.createPayment).not.toHaveBeenCalled();
  });

  it('approve refuses with 409 and never approves on Pi', async () => {
    const res = await approve(post('/api/payments/pi/approve', { paymentId: 'pay_1', piPaymentId: 'pi_payment_1234567890' }));
    expect(res.status).toBe(409);
    expect(m.approvePayment).not.toHaveBeenCalled();
  });

  it('complete refuses with 409 and never finalizes a booking', async () => {
    const res = await complete(post('/api/payments/pi/complete', { paymentId: 'pay_1', piPaymentId: 'pi_payment_1234567890', txid: 'tx_1' }));
    expect(res.status).toBe(409);
    expect(m.finalize).not.toHaveBeenCalled();
  });
});

describe('the refusal cannot be used to probe someone else\'s booking', () => {
  it('create answers 403 for another account\'s booking, not the closed-catalogue 409', async () => {
    m.bookingFindUnique.mockResolvedValue(booking({ userId: 'someone-else' }));
    const res = await create(post('/api/payments/pi/create', { bookingId: 'bk_1' }));
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe('Forbidden');
  });

  it('approve answers 403 for another account\'s payment', async () => {
    m.paymentFindUnique.mockResolvedValue(payment({ userId: 'someone-else' }));
    const res = await approve(post('/api/payments/pi/approve', { paymentId: 'pay_1', piPaymentId: 'pi_payment_1234567890' }));
    expect(res.status).toBe(403);
  });

  it('create answers 404 for a booking that does not exist, same as before the gate', async () => {
    m.bookingFindUnique.mockResolvedValue(null);
    const res = await create(post('/api/payments/pi/create', { bookingId: 'bk_missing' }));
    expect(res.status).toBe(404);
  });

  it('lets the same calls through when the catalogue is open, so the gate is a flag', async () => {
    process.env.CATALOG_OPEN = 'true';
    const res = await create(post('/api/payments/pi/create', { bookingId: 'bk_1' }));
    expect(res.status).not.toBe(409);
  });
});
