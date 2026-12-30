// @vitest-environment node
//
// Two people can book the last room at the same time. The loser's transaction is
// aborted by Postgres or times out, and the route used to answer 500 "Failed to
// create booking", which tells the person the app is broken when the room was
// simply taken. P2028/P2034 are a 409 they can retry; P2024 is the pool never
// handing out a connection, which is a moment's wait (DATA-6).
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { NextRequest } from 'next/server';

const m = vi.hoisted(() => ({
  hotelFindUnique: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock('@/lib/auth/guards', () => ({ requireUser: vi.fn().mockResolvedValue({ userId: 'u1' }) }));
vi.mock('@/lib/rate-limit', () => ({ checkRateLimit: vi.fn().mockResolvedValue(null) }));
vi.mock('@/lib/monitoring/sentry', () => ({ captureException: vi.fn() }));
vi.mock('@/lib/email/notifications', () => ({ sendRefundRequestEmail: vi.fn() }));
vi.mock('@/lib/db', () => ({
  TX_MAX_WAIT_MS: 10_000,
  TX_TIMEOUT_MS: 15_000,
  prisma: {
    $transaction: m.transaction,
    hotel: { findUnique: m.hotelFindUnique },
    booking: { findFirst: vi.fn(), count: vi.fn() },
  },
}));

import { POST } from '@/app/api/bookings/route';

const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();

const book = () =>
  POST(
    new Request('http://localhost/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        type: 'hotel',
        itemId: 'h1',
        startDate: day(10),
        endDate: day(12),
        guests: 2,
        rooms: 1,
        roomType: 'Deluxe',
      }),
    }) as unknown as NextRequest
  );

beforeEach(() => {
  vi.clearAllMocks();
  m.hotelFindUnique.mockResolvedValue({
    name: 'Test Hotel',
    pricePerNight: 100,
    currency: 'USD',
    supplier: 'Test Supplier',
    externalRef: 'TS-1',
    roomTypes: [{ type: 'Deluxe', price: 100, totalRooms: 2 }],
  });
});

describe('a transaction timeout is a 409, not a 500', () => {
  it('a transaction timeout is a 409, not a 500', async () => {
    m.transaction.mockRejectedValue(Object.assign(new Error('Transaction already closed'), { code: 'P2028' }));

    const res = await book();

    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe('That room was taken while you were booking. Try again.');
  });

  it('a write conflict is the same 409', async () => {
    m.transaction.mockRejectedValue(Object.assign(new Error('Write conflict'), { code: 'P2034' }));

    const res = await book();

    expect(res.status).toBe(409);
    expect((await res.json()).error).toBe('That room was taken while you were booking. Try again.');
  });

  it('a pool timeout is a 503 that says to wait, with Retry-After', async () => {
    m.transaction.mockRejectedValue(Object.assign(new Error('Timed out fetching a new connection'), { code: 'P2024' }));

    const res = await book();

    expect(res.status).toBe(503);
    expect(res.headers.get('Retry-After')).toBe('2');
  });
});
