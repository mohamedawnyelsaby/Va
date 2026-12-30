// tests/db/review-rating-concurrency.test.ts
//
// WRITTEN, NEVER EXECUTED. No Postgres on this box, so not one line has run. It
// needs the throwaway database from fix/t99-0 (B0-1) with DATABASE_URL pointing
// at it, and it is listed under "written, never executed" in STATE.md.
//
// Two reviews submitted at the same moment used to read the same average and the
// second write overwrote the first, so the stored rating stopped matching the
// reviews (DATA-12). The recompute is now one UPDATE ... SELECT inside the same
// transaction, which reads and writes in a single statement.
import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);

function assertLocalDatabase(): void {
  const url = process.env.DATABASE_URL;
  if (!url) {throw new Error('DATABASE_URL is not set: the database tests need a throwaway local Postgres');}
  const host = new URL(url).hostname;
  if (!LOCAL_HOSTS.has(host)) {throw new Error(`Refusing to run database tests against "${host}"`);}
}

const RATING_SQL = `UPDATE "Hotel"
  SET rating = COALESCE((SELECT ROUND(AVG(rating)::numeric, 1) FROM "Review"
                          WHERE "itemId" = $1 AND "itemType" = 'hotel'), 0),
      "reviewCount" = (SELECT COUNT(*) FROM "Review"
                        WHERE "itemId" = $1 AND "itemType" = 'hotel')
  WHERE id = $1`;

beforeAll(() => {
  assertLocalDatabase();
});

beforeEach(async () => {
  await prisma.$executeRawUnsafe(
    'TRUNCATE "Review","Hotel","City","User" RESTART IDENTITY CASCADE'
  );
});

afterAll(async () => {
  await prisma.$disconnect();
});

async function seedHotel(): Promise<{ hotelId: string; userId: string }> {
  const user = await prisma.user.create({
    data: { email: `rating-${Date.now()}@example.test`, name: 'Rating Test', role: 'user' },
  });
  const city = await prisma.city.create({
    data: {
      name: 'Rating City', slug: `rating-city-${Date.now()}`, country: 'Egypt', countryCode: 'EG',
      latitude: 31, longitude: 31, timezone: 'Africa/Cairo', currency: 'EGP', language: 'ar', images: [],
    },
  });
  const hotel = await prisma.hotel.create({
    data: {
      name: 'Rating Hotel', description: 'x', address: '1 Street', city: city.name, cityId: city.id,
      country: 'Egypt', latitude: 31, longitude: 31, starRating: 3, amenities: [],
      roomTypes: [{ name: 'Double', price: 100, capacity: 2 }], pricePerNight: 100, currency: 'USD',
      images: [], supplier: 'test', externalRef: `rating-${Date.now()}`,
    },
  });
  return { hotelId: hotel.id, userId: user.id };
}

describe('two reviews submitted together leave the stored rating equal to the rows', () => {
  it('two reviews submitted together leave the stored rating equal to the rows', async () => {
    const { hotelId, userId } = await seedHotel();
    // Two different people: one person cannot review the same hotel twice
    // (Review_userId_itemId_itemType_key), and two people reviewing it at the
    // same moment is the case that lost a write.
    const second = await prisma.user.create({
      data: { email: `rating-two-${Date.now()}@example.test`, name: 'Rating Test Two', role: 'user' },
    });

    // Both writes happen in parallel, each recomputing from the table.
    await Promise.all([
      prisma.$transaction(async (tx) => {
        await tx.review.create({ data: { userId, itemId: hotelId, itemType: 'hotel', rating: 4, comment: 'x', images: [], verified: false } });
        await tx.$executeRawUnsafe(RATING_SQL, hotelId);
      }),
      prisma.$transaction(async (tx) => {
        await tx.review.create({ data: { userId: second.id, itemId: hotelId, itemType: 'hotel', rating: 5, comment: 'y', images: [], verified: false } });
        await tx.$executeRawUnsafe(RATING_SQL, hotelId);
      }),
    ]);

    const hotel = await prisma.hotel.findUniqueOrThrow({ where: { id: hotelId } });
    const reviews = await prisma.review.findMany({ where: { itemId: hotelId, itemType: 'hotel' } });
    const average = reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length;

    expect(reviews).toHaveLength(2);
    expect(hotel.reviewCount).toBe(2);
    expect(hotel.rating).toBeCloseTo(average, 1);
  }, 30_000);
});
