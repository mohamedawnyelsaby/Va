// @vitest-environment node
// The catalogue is closed (middleware.ts). Search used to be the way around
// that gate: it queried the demo hotels directly and returned their invented
// prices and ratings to anyone. It must honour the same flag.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';

const m = vi.hoisted(() => ({
  hotelFindMany: vi.fn(),
  cityFindMany: vi.fn(),
  attractionFindMany: vi.fn(),
  restaurantFindMany: vi.fn(),
}));

vi.mock('@/lib/db', () => ({
  prisma: {
    hotel: { findMany: m.hotelFindMany },
    city: { findMany: m.cityFindMany },
    attraction: { findMany: m.attractionFindMany },
    restaurant: { findMany: m.restaurantFindMany },
  },
}));
vi.mock('@/lib/rate-limit', () => ({ checkRateLimit: async () => null }));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), log: vi.fn() } }));

import { GET } from '@/app/api/search/route';

const call = () =>
  GET(new NextRequest('http://localhost/api/search?q=grand'));

const demoHotel = {
  id: 'demo-1',
  name: 'Grand Paris Hotel',
  description: 'Experience luxury in Paris.',
  shortDescription: 'Luxury 5-star hotel in Paris',
  city: 'Paris',
  country: 'France',
  pricePerNight: 200,
  currency: 'USD',
  starRating: 5,
  rating: 5,
  thumbnail: 'https://example.invalid/x.jpg',
  isFeatured: true,
};

beforeEach(() => {
  vi.clearAllMocks();
  delete process.env.CATALOG_OPEN;
  m.hotelFindMany.mockResolvedValue([demoHotel]);
  m.cityFindMany.mockResolvedValue([]);
  m.attractionFindMany.mockResolvedValue([{ id: 'a1', name: 'Demo Attraction', ticketPrice: 30 }]);
  m.restaurantFindMany.mockResolvedValue([{ id: 'r1', name: 'Demo Restaurant' }]);
});
afterEach(() => {
  delete process.env.CATALOG_OPEN;
});

describe('GET /api/search while the catalogue is closed', () => {
  it('does not return the demo hotels, so their invented prices and ratings are not reachable', async () => {
    const res = await call();
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.hotels).toEqual([]);
    expect(m.hotelFindMany).not.toHaveBeenCalled();
    // The invented price must not appear anywhere in the answer.
    expect(JSON.stringify(body)).not.toContain('200');
    expect(JSON.stringify(body)).not.toContain('Grand Paris Hotel');
  });

  it('does not return demo attractions or restaurants either', async () => {
    const body = await (await call()).json();
    expect(body.attractions).toEqual([]);
    expect(body.restaurants).toEqual([]);
    expect(m.attractionFindMany).not.toHaveBeenCalled();
    expect(m.restaurantFindMany).not.toHaveBeenCalled();
  });

  it('still searches cities, which carry no prices', async () => {
    m.cityFindMany.mockResolvedValue([{ id: 'c1', name: 'Paris', country: 'France' }]);
    const body = await (await call()).json();
    expect(body.cities).toHaveLength(1);
    expect(m.cityFindMany).toHaveBeenCalled();
  });

  it('returns the catalogue again when the flag is set, so the pause is a flag and not a deletion', async () => {
    process.env.CATALOG_OPEN = 'true';
    const body = await (await call()).json();
    expect(body.hotels).toHaveLength(1);
    expect(m.hotelFindMany).toHaveBeenCalled();
  });
});
