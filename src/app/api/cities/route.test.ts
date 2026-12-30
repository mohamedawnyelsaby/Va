// @vitest-environment node
//
// GET /api/cities used to count every hotel on a city, demo rows included, so a
// city advertised 12 hotels and the hotels list then showed none. Every count
// now uses the same real-listing filter as the catalogue, and a city with no
// real hotel is not returned at all (so it cannot show up in popular
// destinations either).
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { NextRequest } from 'next/server';

const m = vi.hoisted(() => ({ cityFindMany: vi.fn(), cityCount: vi.fn() }));

vi.mock('@/lib/db', () => ({
  TX_MAX_WAIT_MS: 10_000, TX_TIMEOUT_MS: 15_000, prisma: { city: { findMany: m.cityFindMany, count: m.cityCount } },
}));

import { GET } from '@/app/api/cities/route';
import { REAL_LISTING_WHERE } from '@/lib/catalog';

const call = (query = '') =>
  GET(new Request(`http://localhost/api/cities${query}`) as unknown as NextRequest);

beforeEach(() => {
  m.cityFindMany.mockReset().mockResolvedValue([]);
  m.cityCount.mockReset().mockResolvedValue(0);
});

describe('GET /api/cities', () => {
  it('counts a city\'s hotels with the real-listing filter, not every row', async () => {
    const res = await call();
    expect(res.status).toBe(200);

    const args = m.cityFindMany.mock.calls[0][0];
    expect(args.include._count.select.hotels).toEqual({ where: REAL_LISTING_WHERE });
  });

  it('returns only cities that have at least one real hotel', async () => {
    await call();

    const args = m.cityFindMany.mock.calls[0][0];
    expect(args.where.hotels).toEqual({ some: REAL_LISTING_WHERE });
  });

  it('counts the total with the same filter, so pagination matches the list', async () => {
    await call();

    const listArgs = m.cityFindMany.mock.calls[0][0];
    expect(m.cityCount.mock.calls[0][0]).toEqual({ where: listArgs.where });
  });

  it('applies both filters to popular destinations', async () => {
    await call('?popular=true');

    const args = m.cityFindMany.mock.calls[0][0];
    expect(args.where).toEqual({ isPopular: true, hotels: { some: REAL_LISTING_WHERE } });
  });
});
