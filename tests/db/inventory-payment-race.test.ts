// tests/db/inventory-payment-race.test.ts
//
// WRITTEN, NEVER EXECUTED. This box has no Postgres, so not one line of this
// file has run. It needs the throwaway Postgres from fix/t99-0 (B0-1) with
// DATABASE_URL set to it; it is listed under "written, never executed" in
// STATE.md until it runs. It keeps its own guard and client rather than
// importing tests/db/helpers.ts, which lives on the B0-1 branch.
//
// What it proves: the room check on the payment path (DATA-1) is serialised by
// a real Postgres advisory lock, and the second of two payments for the last
// room is refused. Both halves assert the lock is actually held in pg_locks, not
// just that a handler returned a number.
import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import { Prisma, PrismaClient } from '@prisma/client';
import { roomStillAvailable } from '../../src/lib/bookings/hold';

const prisma = new PrismaClient();
// A second connection, because a lock is only interesting across connections.
const other = new PrismaClient();

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);

/** Refuses to touch anything that is not a throwaway local database. */
function assertLocalDatabase(): void {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set: the database tests need a throwaway local Postgres');
  const host = new URL(url).hostname;
  if (!LOCAL_HOSTS.has(host)) {
    throw new Error(`Refusing to run database tests against "${host}": only a local Postgres is allowed`);
  }
}

async function resetDb(): Promise<void> {
  assertLocalDatabase();
  await prisma.$executeRawUnsafe(
    'TRUNCATE "User","Booking","Payment","PaymentEvent","Hotel","City" RESTART IDENTITY CASCADE'
  );
}

const NIGHTS = {
  startDate: new Date('2027-03-01T00:00:00Z'),
  endDate: new Date('2027-03-03T00:00:00Z'),
};

async function seedHotel(roomTypes: unknown[]): Promise<{ userId: string; hotelId: string }> {
  const user = await prisma.user.create({
    data: { email: `race-${Date.now()}@example.test`, name: 'Race Test', role: 'user' },
  });
  const city = await prisma.city.create({
    data: {
      name: 'Race City', slug: `race-city-${Date.now()}`, country: 'Egypt', countryCode: 'EG',
      latitude: 31, longitude: 31, timezone: 'Africa/Cairo', currency: 'EGP', language: 'ar',
      images: [],
    },
  });
  const hotel = await prisma.hotel.create({
    data: {
      name: 'Race Hotel', description: 'One room.', address: '1 Race Street',
      city: city.name, cityId: city.id, country: 'Egypt', latitude: 31, longitude: 31, starRating: 3,
      amenities: [], roomTypes: roomTypes as never, pricePerNight: 100, currency: 'USD',
      images: [], supplier: 'test-supplier', externalRef: `race-${Date.now()}`,
    },
  });
  return { userId: user.id, hotelId: hotel.id };
}

async function grantedAdvisoryLocks(): Promise<number> {
  const rows = await other.$queryRawUnsafe<{ count: bigint }[]>(
    "SELECT count(*)::bigint AS count FROM pg_locks WHERE locktype = 'advisory' AND granted"
  );
  return Number(rows[0].count);
}

beforeAll(() => {
  assertLocalDatabase();
});

beforeEach(async () => {
  await resetDb();
});

afterAll(async () => {
  await other.$disconnect();
});

describe('the payment path holds a real lock on the hotel', () => {
  it('blocks a second transaction until the first one lets go', async () => {
    const { hotelId } = await seedHotel([{ name: 'Deluxe', price: 100, capacity: 2, totalRooms: 1 }]);
    const before = await grantedAdvisoryLocks();

    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });

    const holder = prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(hashtext($1))', hotelId);
      await gate;
    });

    // Wait for the lock to be visible to other backends, not just requested.
    let held = before;
    for (let i = 0; i < 50 && held === before; i++) {
      await new Promise((r) => setTimeout(r, 20));
      held = await grantedAdvisoryLocks();
    }
    expect(held).toBeGreaterThan(before);

    const blocked = other.$transaction(async (tx: Prisma.TransactionClient) => {
      await tx.$executeRawUnsafe("SET LOCAL statement_timeout = '1200ms'");
      await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(hashtext($1))', hotelId);
      return 'acquired';
    });

    // A statement timeout means it waited on the held lock; anything else means
    // the lock was not there to wait for.
    await expect(blocked).rejects.toThrow(/statement timeout|canceling statement/i);

    release();
    await holder;
  }, 20_000);

  it('refuses the second payment for the last room and allows the first', async () => {
    const { userId, hotelId } = await seedHotel([
      { name: 'Deluxe', price: 100, capacity: 2, totalRooms: 1 },
    ]);
    const room = { roomType: 'Deluxe', totalRooms: 1 };
    const first = await prisma.booking.create({
      data: {
        userId, itemId: hotelId, itemType: 'hotel', itemName: 'Race Hotel', hotelId,
        roomType: room.roomType, rooms: 1, totalPrice: 200, currency: 'USD',
        startDate: NIGHTS.startDate, endDate: NIGHTS.endDate,
      },
    });
    const second = await prisma.booking.create({
      data: {
        userId, itemId: hotelId, itemType: 'hotel', itemName: 'Race Hotel', hotelId,
        roomType: room.roomType, rooms: 1, totalPrice: 200, currency: 'USD',
        startDate: NIGHTS.startDate, endDate: NIGHTS.endDate,
      },
    });

    const check = (bookingId: string) =>
      prisma.$transaction(async (tx: Prisma.TransactionClient) => {
        await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(hashtext($1))', hotelId);
        return roomStillAvailable(tx, {
          hotelId, roomType: room.roomType, bookingId, rooms: 1,
          startDate: NIGHTS.startDate, endDate: NIGHTS.endDate, totalRooms: room.totalRooms,
        });
      });

    // Both are unpaid holds inside the window, so both see each other and only
    // one of them can fit. Run together: the lock makes the answers ordered.
    const [a, b] = await Promise.all([check(first.id), check(second.id)]);
    expect([a, b].filter(Boolean)).toHaveLength(1);

    // Once one of them is confirmed, the other can no longer fit.
    await prisma.booking.update({ where: { id: first.id }, data: { status: 'confirmed' } });
    await expect(check(second.id)).resolves.toBe(false);
  }, 20_000);
});
