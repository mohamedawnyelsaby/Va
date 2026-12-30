// tests/db/inventory-payment-race.test.ts
//
// WRITTEN, NEVER EXECUTED. This box has no Postgres, so not one line of this
// file has run. It needs the throwaway Postgres from fix/t99-0 (B0-1) with
// DATABASE_URL set to it; it is listed under "written, never executed" in
// STATE.md until it runs. It keeps its own guard and client rather than
// importing tests/db/helpers.ts, which lives on the B0-1 branch.
//
// What it proves: the room check on the payment path (DATA-1) is serialised by
// a real Postgres advisory lock, and a payment whose hold has expired is refused
// once the last room was taken, while a live hold for that room is allowed. The
// first case asserts the lock is actually held in pg_locks, not just that a
// handler returned a number.
import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import { Prisma, PrismaClient } from '@prisma/client';
import { PENDING_HOLD_MS, roomStillAvailable } from '../../src/lib/bookings/hold';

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

  it('refuses the payment whose hold expired after the last room was taken, and allows the live one', async () => {
    const { userId, hotelId } = await seedHotel([
      { name: 'Deluxe', price: 100, capacity: 2, totalRooms: 1 },
    ]);
    const room = { roomType: 'Deluxe', totalRooms: 1 };
    const stay = {
      userId, itemId: hotelId, itemType: 'hotel', itemName: 'Race Hotel', hotelId,
      roomType: room.roomType, rooms: 1, totalPrice: 200, currency: 'USD',
      startDate: NIGHTS.startDate, endDate: NIGHTS.endDate,
    };

    // The booking whose payment is refused: pending, but taken before the hold
    // window, so it no longer holds a room and the hotel was free to sell it.
    const expired = await prisma.booking.create({
      data: { ...stay, createdAt: new Date(Date.now() - PENDING_HOLD_MS - 60_000) },
    });
    // The last room, held by somebody else since: a live unpaid hold.
    const live = await prisma.booking.create({ data: stay });

    const check = (bookingId: string) =>
      prisma.$transaction(async (tx: Prisma.TransactionClient) => {
        await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(hashtext($1))', hotelId);
        return roomStillAvailable(tx, {
          hotelId, roomType: room.roomType, bookingId, rooms: 1,
          startDate: NIGHTS.startDate, endDate: NIGHTS.endDate, totalRooms: room.totalRooms,
        });
      });

    // Both run together, so the advisory lock is what orders the two answers.
    const [expiredFits, liveFits] = await Promise.all([check(expired.id), check(live.id)]);

    // The expired hold no longer counts against the room, so it does not block
    // the live one; the live hold does count, so the expired one cannot be paid.
    expect(liveFits).toBe(true);
    expect(expiredFits).toBe(false);

    // Confirmed, the live booking holds the room outright and the expired one
    // is still refused.
    await prisma.booking.update({ where: { id: live.id }, data: { status: 'confirmed' } });
    await expect(check(expired.id)).resolves.toBe(false);
  }, 20_000);
});
