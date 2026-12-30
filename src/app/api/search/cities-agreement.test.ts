// @vitest-environment node
//
// Search and /api/cities must agree about which cities exist. /api/cities only
// returns a city that has at least one real, bookable hotel, but the cities
// branch of /api/search had no such filter, so /api/search?q=paris returned a
// Paris row while /api/cities returned an empty list.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const m = vi.hoisted(() => ({ cityFindMany: vi.fn(), cityCount: vi.fn() }));

vi.mock('@/lib/db', () => ({
  TX_MAX_WAIT_MS: 10_000, TX_TIMEOUT_MS: 15_000, prisma: {
    hotel: { findMany: vi.fn() },
    city: { findMany: m.cityFindMany, count: m.cityCount },
    attraction: { findMany: vi.fn() },
    restaurant: { findMany: vi.fn() },
  },
}));
vi.mock('@/lib/rate-limit', () => ({ checkRateLimit: async () => null }));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), log: vi.fn() } }));

import { GET as search } from '@/app/api/search/route';
import { GET as cities } from '@/app/api/cities/route';
import { REAL_LISTING_WHERE } from '@/lib/catalog';

// A city that only ever had demo hotels, and a city with a real listing.
const fixture = [
  {
    id: 'c-paris',
    name: 'Paris',
    slug: 'paris',
    country: 'France',
    description: 'The city of light.',
    hotels: [{ supplier: null, externalRef: null }],
  },
  {
    id: 'c-cairo',
    name: 'Cairo',
    slug: 'cairo',
    country: 'Egypt',
    description: 'Capital on the Nile.',
    hotels: [{ supplier: 'acme', externalRef: 'ACM-1' }],
  },
];

function isReal(hotel: { supplier: string | null; externalRef: string | null }) {
  return hotel.supplier !== null && hotel.externalRef !== null;
}

// Minimal stand-in for Postgres: apply the where clause the route built.
function matches(city: (typeof fixture)[number], where: Record<string, unknown>) {
  const hotels = where.hotels as { some?: unknown } | undefined;
  if (hotels?.some !== undefined && !city.hotels.some(isReal)) {
    return false;
  }
  const or = where.OR as Array<Record<string, { contains?: string }>> | undefined;
  if (or) {
    const hit = or.some((cond) =>
      Object.entries(cond).some(([field, spec]) => {
        const value = (city as Record<string, unknown>)[field];
        return (
          typeof value === 'string' &&
          typeof spec.contains === 'string' &&
          value.toLowerCase().includes(spec.contains.toLowerCase())
        );
      })
    );
    if (!hit) {return false;}
  }
  return true;
}

const callSearch = (q: string) =>
  search(new NextRequest(`http://localhost/api/search?q=${encodeURIComponent(q)}`));

const callCities = (term: string) =>
  cities(
    new Request(`http://localhost/api/cities?search=${encodeURIComponent(term)}`) as unknown as NextRequest
  );

beforeEach(() => {
  delete process.env.CATALOG_OPEN;
  m.cityFindMany.mockReset().mockImplementation(async (args: { where: Record<string, unknown> }) =>
    fixture.filter((city) => matches(city, args.where))
  );
  m.cityCount.mockReset().mockImplementation(async (args: { where: Record<string, unknown> }) =>
    fixture.filter((city) => matches(city, args.where)).length
  );
});

describe('GET /api/search cities', () => {
  it('returns the same cities as /api/cities for the same term', async () => {
    const searchSlugs = (await (await callSearch('paris')).json()).cities
      .map((c: { slug: string }) => c.slug)
      .sort();
    const citiesSlugs = (await (await callCities('paris')).json()).cities
      .map((c: { slug: string }) => c.slug)
      .sort();

    expect(searchSlugs).toEqual(citiesSlugs);
    // Paris only had demo hotels, so neither endpoint may offer it.
    expect(searchSlugs).toEqual([]);
  });

  it('keeps a city that has a real listing, exactly as /api/cities does', async () => {
    const searchSlugs = (await (await callSearch('cairo')).json()).cities.map(
      (c: { slug: string }) => c.slug
    );
    const citiesSlugs = (await (await callCities('cairo')).json()).cities.map(
      (c: { slug: string }) => c.slug
    );

    expect(searchSlugs).toEqual(['cairo']);
    expect(searchSlugs).toEqual(citiesSlugs);
  });

  it('filters the cities branch with the same real-listing filter /api/cities uses', async () => {
    await callSearch('paris');

    const args = m.cityFindMany.mock.calls[0][0];
    expect(args.where.hotels).toEqual({ some: REAL_LISTING_WHERE });
  });
});
