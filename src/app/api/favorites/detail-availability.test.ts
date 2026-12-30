// @vitest-environment node
//
// A saved card used to be a link to /[locale]/<vertical>/<id> unconditionally.
// While the catalogue is closed that page answers 404 (src/middleware.ts), and
// an attraction or restaurant detail page answers 404 whenever it is asked for,
// because the vertical is hidden. The list route now says, per item, whether
// its detail page can render, so the card can stop being a link.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';

const m = vi.hoisted(() => ({
  findMany: vi.fn(),
  count: vi.fn(),
}));

vi.mock('@/lib/db', () => ({
  TX_MAX_WAIT_MS: 10_000, TX_TIMEOUT_MS: 15_000, prisma: { favorite: { findMany: m.findMany, count: m.count } },
}));
vi.mock('@/lib/auth/guards', () => ({ requireUser: async () => ({ userId: 'u1' }) }));
vi.mock('@/lib/rate-limit', () => ({ checkRateLimit: async () => null }));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), log: vi.fn() } }));

import { GET } from '@/app/api/favorites/route';

const call = () => GET(new NextRequest('http://localhost/api/favorites'));

const row = (overrides: Record<string, unknown>) => ({
  id: 'fav',
  itemId: 'item',
  itemType: 'hotel',
  createdAt: new Date('2026-12-27T00:00:00Z'),
  hotel: null,
  attraction: null,
  restaurant: null,
  ...overrides,
});

const DEMO_HOTEL = {
  id: 'demo-hotel',
  name: 'Grand Paris Hotel',
  city: 'Paris',
  country: 'France',
  thumbnail: null,
  pricePerNight: 200,
  currency: 'USD',
  rating: 5,
  supplier: null,
  externalRef: null,
};

const REAL_HOTEL = {
  id: 'real-hotel',
  name: 'Nile View Hotel',
  city: 'Cairo',
  country: 'Egypt',
  thumbnail: null,
  pricePerNight: 140,
  currency: 'USD',
  rating: 4.5,
  supplier: 'acme-travel',
  externalRef: 'ACM-77',
};

const ATTRACTION = {
  id: 'attr-1',
  name: 'Old Cairo Walk',
  city: 'Cairo',
  country: 'Egypt',
  thumbnail: null,
  ticketPrice: 20,
  currency: 'USD',
  rating: 4,
  supplier: 'acme-travel',
  externalRef: 'ACM-88',
};

const RESTAURANT = {
  id: 'rest-1',
  name: 'Nile Terrace',
  city: 'Cairo',
  country: 'Egypt',
  thumbnail: null,
  priceRange: '$$',
  rating: 4,
};

beforeEach(() => {
  vi.clearAllMocks();
  delete process.env.CATALOG_OPEN;
  m.count.mockResolvedValue(3);
});
afterEach(() => {
  delete process.env.CATALOG_OPEN;
});

async function listWith(rows: unknown[]) {
  m.findMany.mockResolvedValue(rows);
  const res = await call();
  expect(res.status).toBe(200);
  return (await res.json()) as { favorites: Array<Record<string, unknown>> };
}

describe('GET /api/favorites says whether each detail page can render', () => {
  it('marks a saved hotel unavailable while the catalogue is closed', async () => {
    const body = await listWith([row({ id: 'fav1', itemId: 'demo-hotel', hotel: DEMO_HOTEL })]);

    expect(body.favorites[0].detailAvailable).toBe(false);
  });

  it('still returns the card, its id and its remove handle', async () => {
    const body = await listWith([row({ id: 'fav1', itemId: 'demo-hotel', hotel: DEMO_HOTEL })]);

    expect(body.favorites[0].favoriteId).toBe('fav1');
    expect(body.favorites[0].itemId).toBe('demo-hotel');
    expect(body.favorites[0].name).toBe('Grand Paris Hotel');
  });

  it('marks a real hotel available once the catalogue is open', async () => {
    process.env.CATALOG_OPEN = 'true';
    const body = await listWith([row({ id: 'fav2', itemId: 'real-hotel', hotel: REAL_HOTEL })]);

    expect(body.favorites[0].detailAvailable).toBe(true);
  });

  it('keeps a demo hotel unavailable even with the catalogue open', async () => {
    process.env.CATALOG_OPEN = 'true';
    const body = await listWith([row({ id: 'fav1', itemId: 'demo-hotel', hotel: DEMO_HOTEL })]);

    expect(body.favorites[0].detailAvailable).toBe(false);
  });

  it('marks attraction and restaurant favourites unavailable whatever the flag says', async () => {
    process.env.CATALOG_OPEN = 'true';
    const body = await listWith([
      row({ id: 'fav3', itemId: 'attr-1', itemType: 'attraction', hotel: null, attraction: ATTRACTION }),
      row({ id: 'fav4', itemId: 'rest-1', itemType: 'restaurant', hotel: null, restaurant: RESTAURANT }),
    ]);

    expect(body.favorites.map((f) => f.detailAvailable)).toEqual([false, false]);
  });
});
