// @vitest-environment node
// A favourited demo hotel must not carry its invented price back to the user
// while the catalogue is closed. The card still renders; the figure does not.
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

const favourite = {
  id: 'fav1',
  itemId: 'demo-hotel',
  itemType: 'hotel',
  createdAt: new Date('2026-12-17T00:00:00Z'),
  hotel: {
    id: 'demo-hotel',
    name: 'Grand Paris Hotel',
    city: 'Paris',
    country: 'France',
    thumbnail: 'https://example.invalid/x.jpg',
    pricePerNight: 200,
    currency: 'USD',
    rating: 5,
  },
  attraction: null,
  restaurant: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  delete process.env.CATALOG_OPEN;
  m.findMany.mockResolvedValue([favourite]);
  m.count.mockResolvedValue(1);
});
afterEach(() => {
  delete process.env.CATALOG_OPEN;
});

describe('GET /api/favorites while the catalogue is closed', () => {
  it('returns the favourite without a price, so the invented figure does not come back', async () => {
    const body = await (await call()).json();

    expect(body.favorites).toHaveLength(1);
    expect(body.favorites[0].name).toBe('Grand Paris Hotel');
    expect(body.favorites[0].price).toBeNull();
    expect(body.favorites[0].currency).toBeNull();
    expect(JSON.stringify(body)).not.toContain('200');
  });

  it('still returns the card itself, so the user can unsave it', async () => {
    const body = await (await call()).json();
    expect(body.favorites[0].favoriteId).toBe('fav1');
    expect(body.favorites[0].city).toBe('Paris');
  });

  it('returns the price again when the catalogue is open', async () => {
    process.env.CATALOG_OPEN = 'true';
    const body = await (await call()).json();
    expect(body.favorites[0].price).toBe(200);
    expect(body.favorites[0].currency).toBe('USD');
  });
});
