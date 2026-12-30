// @vitest-environment node
//
// `q` had no upper bound and was echoed back in the response, so a 20,000
// character query produced a 20,000 character response and a LIKE pattern of
// that length against four tables. /api/cities already slices its term to 100
// characters; search now clamps the same way and echoes only the clamped value.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const m = vi.hoisted(() => ({
  hotelFindMany: vi.fn(),
  cityFindMany: vi.fn(),
  attractionFindMany: vi.fn(),
  restaurantFindMany: vi.fn(),
}));

vi.mock('@/lib/db', () => ({
  TX_MAX_WAIT_MS: 10_000, TX_TIMEOUT_MS: 15_000, prisma: {
    hotel: { findMany: m.hotelFindMany },
    city: { findMany: m.cityFindMany },
    attraction: { findMany: m.attractionFindMany },
    restaurant: { findMany: m.restaurantFindMany },
  },
}));
vi.mock('@/lib/rate-limit', () => ({ checkRateLimit: async () => null }));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), log: vi.fn() } }));

import { GET } from '@/app/api/search/route';

const call = (q: string) =>
  GET(new NextRequest(`http://localhost/api/search?q=${encodeURIComponent(q)}`));

beforeEach(() => {
  vi.clearAllMocks();
  delete process.env.CATALOG_OPEN;
  m.hotelFindMany.mockResolvedValue([]);
  m.cityFindMany.mockResolvedValue([]);
  m.attractionFindMany.mockResolvedValue([]);
  m.restaurantFindMany.mockResolvedValue([]);
});

describe('GET /api/search query length', () => {
  it('clamps a 20,000 character q to 100 characters and echoes only that', async () => {
    const long = 'a'.repeat(20000);
    const res = await call(long);
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.query).toBe('a'.repeat(100));
    // The response must not carry the query back at its original size.
    expect(JSON.stringify(body).length).toBeLessThan(2000);
  });

  it('passes the clamped term to the database, not the full string', async () => {
    const long = 'b'.repeat(20000);
    await call(long);

    const contains = m.cityFindMany.mock.calls[0][0].where.OR[0].name.contains;
    expect(contains).toBe('b'.repeat(100));
  });

  it('leaves a normal query alone', async () => {
    const body = await (await call('paris')).json();
    expect(body.query).toBe('paris');
    expect(m.cityFindMany.mock.calls[0][0].where.OR[0].name.contains).toBe('paris');
  });
});
