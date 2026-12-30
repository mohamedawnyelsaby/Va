// @vitest-environment node
//
// The page shows one number and the server charges another when the Pi rate
// moves between the quote and the click. The client now says which number it
// showed, and the server refuses when its own computation no longer matches
// (PAY-7).
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const m = vi.hoisted(() => ({
  requireUser: vi.fn(),
  findBooking: vi.fn(),
  createPayment: vi.fn(),
  updatePayment: vi.fn(),
  toPiAmount: vi.fn(),
}));

vi.mock('@/lib/rate-limit', () => ({ checkRateLimit: vi.fn().mockResolvedValue(null) }));
vi.mock('@/lib/auth/guards', () => ({ requireUser: m.requireUser }));
vi.mock('@/lib/logger', () => ({ logger: { log: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock('@/lib/monitoring/sentry', () => ({ captureException: vi.fn() }));
vi.mock('@/lib/pricing', () => ({ toPiAmount: m.toPiAmount }));
vi.mock('@/lib/db', () => ({
  TX_MAX_WAIT_MS: 10_000, TX_TIMEOUT_MS: 15_000, prisma: {
    booking: { findUnique: m.findBooking },
    payment: { create: m.createPayment, update: m.updatePayment },
  },
}));

import { POST } from '@/app/api/payments/pi/create/route';

const req = (body: unknown) =>
  new NextRequest('http://localhost/api/payments/pi/create', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });

const booking = {
  id: 'b1',
  userId: 'u1',
  status: 'pending',
  paymentStatus: 'unpaid',
  startDate: new Date(Date.now() + 10 * 86_400_000),
  totalPrice: 100,
  currency: 'USD',
  itemName: 'Hotel',
  payments: [],
};

beforeEach(() => {
  process.env.CATALOG_OPEN = 'true';
  vi.clearAllMocks();
  m.requireUser.mockResolvedValue({ userId: 'u1' });
  m.findBooking.mockResolvedValue(booking);
  m.toPiAmount.mockReturnValue(31.4);
  m.createPayment.mockResolvedValue({ id: 'pay1' });
});

describe('POST /api/payments/pi/create — the quoted amount', () => {
  it('refuses when the rate moved between the quote and the click', async () => {
    const res = await POST(req({ bookingId: 'b1', expectedAmount: 31.39 }));

    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.error).toBe('The Pi price changed. Review the total and confirm again.');
    expect(body.amount).toBe(31.4);
    expect(m.createPayment).not.toHaveBeenCalled();
  });

  it('still creates a payment when the client sends no expected amount', async () => {
    const res = await POST(req({ bookingId: 'b1' }));

    expect(res.status).toBe(200);
    expect(m.createPayment).toHaveBeenCalledTimes(1);
  });

  it('accepts a quote that matches to the last decimal', async () => {
    const res = await POST(req({ bookingId: 'b1', expectedAmount: 31.4 }));

    expect(res.status).toBe(200);
    expect(m.createPayment).toHaveBeenCalledTimes(1);
  });
});
