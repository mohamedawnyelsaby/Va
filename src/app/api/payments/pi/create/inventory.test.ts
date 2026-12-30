// @vitest-environment node
//
// The room was held when the booking was made. Between the booking and the
// click the hold can expire, or the last room can be sold to someone else, and
// the person would pay for a room nobody can honour. The create route now runs
// the same locked aggregate the booking path runs, excluding its own row, and
// refuses when the room is gone (DATA-1).
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const m = vi.hoisted(() => ({
  requireUser: vi.fn(),
  findBooking: vi.fn(),
  findHotel: vi.fn(),
  createPayment: vi.fn(),
  updatePayment: vi.fn(),
  toPiAmount: vi.fn(),
  resolveNightlyPrice: vi.fn(),
  executeRaw: vi.fn(),
  aggregate: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock('@/lib/rate-limit', () => ({ checkRateLimit: vi.fn().mockResolvedValue(null) }));
vi.mock('@/lib/auth/guards', () => ({ requireUser: m.requireUser }));
vi.mock('@/lib/logger', () => ({ logger: { log: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock('@/lib/monitoring/sentry', () => ({ captureException: vi.fn() }));
vi.mock('@/lib/pricing', () => ({
  toPiAmount: m.toPiAmount,
  resolveNightlyPrice: m.resolveNightlyPrice,
}));
vi.mock('@/lib/db', () => {
  const tx = {
    $executeRaw: m.executeRaw,
    booking: { aggregate: m.aggregate },
  };
  return {
    TX_MAX_WAIT_MS: 10_000,
    TX_TIMEOUT_MS: 15_000,
    prisma: {
      $transaction: (fn: (t: typeof tx) => unknown) => m.transaction(fn, tx),
      booking: { findUnique: m.findBooking },
      hotel: { findUnique: m.findHotel },
      payment: { create: m.createPayment, update: m.updatePayment },
    },
  };
});

import { POST } from '@/app/api/payments/pi/create/route';

const req = () =>
  new NextRequest('http://localhost/api/payments/pi/create', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ bookingId: 'b1' }),
  });

const booking = {
  id: 'b1',
  userId: 'u1',
  status: 'pending',
  paymentStatus: 'unpaid',
  itemType: 'hotel',
  hotelId: 'h1',
  roomType: 'Deluxe',
  rooms: 1,
  startDate: new Date(Date.now() + 10 * 86_400_000),
  endDate: new Date(Date.now() + 12 * 86_400_000),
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
  m.findHotel.mockResolvedValue({ roomTypes: [] });
  m.toPiAmount.mockReturnValue(31.4);
  m.createPayment.mockResolvedValue({ id: 'pay1' });
  m.resolveNightlyPrice.mockReturnValue({ roomType: 'Deluxe', price: 100, totalRooms: 1 });
  m.executeRaw.mockResolvedValue(undefined);
  m.aggregate.mockResolvedValue({ _sum: { rooms: 0 } });
  m.transaction.mockImplementation(async (fn: (t: unknown) => unknown, tx: unknown) => fn(tx));
});

describe('POST /api/payments/pi/create — the room is still there', () => {
  it('takes the hotel lock before it counts the rooms', async () => {
    const res = await POST(req());

    expect(res.status).toBe(200);
    expect(m.executeRaw).toHaveBeenCalledTimes(1);
    const sql = (m.executeRaw.mock.calls[0][0] as TemplateStringsArray).join('?');
    expect(sql).toContain('pg_advisory_xact_lock');

    // The count runs inside the lock, not beside it: the lock statement is
    // issued first, and the aggregate is asked about this hotel and room type
    // while excluding this booking's own row.
    expect(m.executeRaw.mock.invocationCallOrder[0]).toBeLessThan(
      m.aggregate.mock.invocationCallOrder[0]
    );
    const where = m.aggregate.mock.calls[0][0].where;
    expect(where.hotelId).toBe('h1');
    expect(where.roomType).toBe('Deluxe');
    expect(where.id).toEqual({ not: 'b1' });
  });

  it('refuses to charge when the last room was taken after the booking was made', async () => {
    m.aggregate.mockResolvedValue({ _sum: { rooms: 1 } });

    const res = await POST(req());

    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe('This room is no longer available');
    expect(m.createPayment).not.toHaveBeenCalled();
  });
});
