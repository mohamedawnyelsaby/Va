// @vitest-environment node
//
// Provenance decides what search may show; the flag only decides whether the
// catalogue may be shown at all.
//
// This replaces the old catalogue-gate test. That test proved one thing: the
// env flag closes the door. Its positive case was
//     process.env.CATALOG_OPEN = 'true';
//     expect(body.hotels).toHaveLength(1);      // the demo hotel, back again
// which is the defect H3 names: a row with no supplier and no externalRef is
// demo data (prisma/seed.ts builds "Grand <city> Hotel" from a template), and
// its invented price and rating would have been published the moment someone
// opened the flag. Provenance is a property of the row, not of a global switch,
// so the property has to hold with the flag open. That is what is pinned here.
//
// The fake Prisma below applies the where clause the route builds, the way
// cities-agreement.test.ts already does for the cities branch, so the rows
// asserted on are the rows the query would actually return.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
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
import { REAL_LISTING_WHERE } from '@/lib/catalog';

type Row = Record<string, unknown>;

/**
 * Minimal stand-in for Postgres: apply the where clause the route built. Only
 * the operators this route uses are implemented — `{ not: null }` on a nullable
 * column and `OR: [{ field: { contains } }]` — and anything else is ignored, so
 * a new operator has to be added here before it can be asserted on.
 */
function matches(row: Row, where: Record<string, unknown>): boolean {
  for (const [field, spec] of Object.entries(where)) {
    if (field === 'OR') {
      const or = spec as Array<Record<string, { contains?: string }>>;
      const hit = or.some((cond) =>
        Object.entries(cond).some(([key, condition]) => {
          const value = row[key];
          return (
            typeof value === 'string' &&
            typeof condition.contains === 'string' &&
            value.toLowerCase().includes(condition.contains.toLowerCase())
          );
        })
      );
      if (!hit) {return false;}
      continue;
    }
    const nullable = spec as { not?: unknown };
    if (nullable && typeof nullable === 'object' && 'not' in nullable && nullable.not === null) {
      if (row[field] === null || row[field] === undefined) {return false;}
    }
  }
  return true;
}

// Demo rows, exactly as prisma/seed.ts writes them: no supplier, no externalRef.
const demoHotel = {
  id: 'h-demo',
  name: 'Grand Paris Hotel',
  description: 'Experience luxury in Paris.',
  city: 'Paris',
  country: 'France',
  pricePerNight: 200,
  currency: 'USD',
  starRating: 5,
  rating: 5,
  supplier: null,
  externalRef: null,
};
// A row with a supplier but no reference for it is not bookable either.
const halfHotel = {
  id: 'h-half',
  name: 'Grand Half Paris Hotel',
  description: 'A supplier, no reference.',
  city: 'Paris',
  country: 'France',
  pricePerNight: 210,
  currency: 'USD',
  starRating: 4,
  rating: 4,
  supplier: 'acme',
  externalRef: null,
};
// The only kind of row that is a listing.
const realHotel = {
  id: 'h-real',
  name: 'Grand Paris Listing',
  description: 'A real property from a supplier.',
  city: 'Paris',
  country: 'France',
  pricePerNight: 240,
  currency: 'USD',
  starRating: 4,
  rating: 4,
  supplier: 'acme',
  externalRef: 'ACM-H-1',
};

const demoAttraction = {
  id: 'a-demo',
  name: 'Grand Demo Attraction',
  description: 'Demo.',
  category: 'museum',
  city: 'Paris',
  country: 'France',
  ticketPrice: 30,
  currency: 'USD',
  rating: 5,
  supplier: null,
  externalRef: null,
};
const realAttraction = {
  id: 'a-real',
  name: 'Grand Real Attraction',
  description: 'Real.',
  category: 'museum',
  city: 'Paris',
  country: 'France',
  ticketPrice: 35,
  currency: 'USD',
  rating: 4,
  supplier: 'acme',
  externalRef: 'ACM-A-1',
};

const restaurants = [
  { id: 'r1', name: 'Grand Demo Restaurant', description: 'Demo.', city: 'Paris', priceRange: '$$$', rating: 5 },
];

const call = (qs = 'q=grand') => GET(new NextRequest(`http://localhost/api/search?${qs}`));

beforeEach(() => {
  vi.clearAllMocks();
  delete process.env.CATALOG_OPEN;
  m.hotelFindMany.mockImplementation(async (args: { where: Record<string, unknown> }) =>
    [demoHotel, halfHotel, realHotel].filter((row) => matches(row, args.where))
  );
  m.attractionFindMany.mockImplementation(async (args: { where: Record<string, unknown> }) =>
    [demoAttraction, realAttraction].filter((row) => matches(row, args.where))
  );
  m.restaurantFindMany.mockImplementation(async () => restaurants);
  // Cities are covered by cities-agreement.test.ts; they are out of scope here.
  m.cityFindMany.mockResolvedValue([]);
});
afterEach(() => {
  delete process.env.CATALOG_OPEN;
});

describe('GET /api/search — hotels carry provenance', () => {
  it('with the catalogue open, a hotel with no supplier never appears', async () => {
    process.env.CATALOG_OPEN = 'true';
    const body = await (await call()).json();

    expect(body.hotels.map((h: { id: string }) => h.id)).toEqual(['h-real']);
    // The demo row's invented price and name must not reach the client at all.
    expect(JSON.stringify(body)).not.toContain('Grand Paris Hotel');
    expect(JSON.stringify(body)).not.toContain('"pricePerNight":200');
  });

  it('with the catalogue open, a hotel with a supplier but no externalRef never appears', async () => {
    process.env.CATALOG_OPEN = 'true';
    const body = await (await call()).json();
    expect(body.hotels.map((h: { id: string }) => h.id)).not.toContain('h-half');
  });

  it('with the catalogue open, a row that has both supplier and externalRef does appear', async () => {
    process.env.CATALOG_OPEN = 'true';
    const body = await (await call()).json();
    const ids = body.hotels.map((h: { id: string }) => h.id);
    expect(ids).toContain('h-real');
    expect(body.totalResults).toBeGreaterThan(0);
  });

  it('sends the real-listing filter to the database, not just to the response', async () => {
    process.env.CATALOG_OPEN = 'true';
    await call();
    expect(m.hotelFindMany.mock.calls[0][0].where).toMatchObject(REAL_LISTING_WHERE);
  });
});

describe('GET /api/search — attractions carry provenance', () => {
  it('with the catalogue open, an attraction with no supplier never appears', async () => {
    process.env.CATALOG_OPEN = 'true';
    const body = await (await call()).json();
    expect(body.attractions.map((a: { id: string }) => a.id)).toEqual(['a-real']);
    expect(JSON.stringify(body)).not.toContain('Grand Demo Attraction');
  });

  it('sends the real-listing filter to the database for attractions too', async () => {
    process.env.CATALOG_OPEN = 'true';
    await call();
    expect(m.attractionFindMany.mock.calls[0][0].where).toMatchObject(REAL_LISTING_WHERE);
  });
});

describe('GET /api/search — restaurants are not searched at all', () => {
  it('returns no restaurants while the catalogue is open, and does not query them', async () => {
    process.env.CATALOG_OPEN = 'true';
    const body = await (await call()).json();

    expect(body.restaurants).toEqual([]);
    expect(m.restaurantFindMany).not.toHaveBeenCalled();
    expect(JSON.stringify(body)).not.toContain('Grand Demo Restaurant');
  });

  it('returns no restaurants when the caller asks for that vertical by name', async () => {
    process.env.CATALOG_OPEN = 'true';
    const body = await (await call('q=grand&type=restaurants')).json();

    expect(body.restaurants).toEqual([]);
    expect(m.restaurantFindMany).not.toHaveBeenCalled();
  });
});

describe('GET /api/search — the closed catalogue is unchanged', () => {
  it('with the flag unset every vertical is empty and no catalogue query runs', async () => {
    const body = await (await call()).json();

    expect(body.hotels).toEqual([]);
    expect(body.attractions).toEqual([]);
    expect(body.restaurants).toEqual([]);
    expect(m.hotelFindMany).not.toHaveBeenCalled();
    expect(m.attractionFindMany).not.toHaveBeenCalled();
    expect(m.restaurantFindMany).not.toHaveBeenCalled();
  });

  it('with the flag unset it still answers catalogueOpen:false, which is what the banner reads', async () => {
    const body = await (await call()).json();
    expect(body.catalogueOpen).toBe(false);
  });

  it('with the flag unset it still searches cities, which carry no prices', async () => {
    m.cityFindMany.mockResolvedValue([{ id: 'c1', name: 'Paris', country: 'France' }]);
    const body = await (await call()).json();
    expect(body.cities).toHaveLength(1);
    expect(m.cityFindMany).toHaveBeenCalled();
  });
});
