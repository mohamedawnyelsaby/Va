// tests/db/seed-idempotent.test.ts
//
// WRITTEN, NEVER EXECUTED. This box has no Postgres, so not one line has run. It
// needs the throwaway database from fix/t99-0 (B0-1) with DATABASE_URL pointing at
// it, and it is listed under "written, never executed" in STATE.md.
//
// The seed used `create` for everything, so running it twice doubled every row
// (DATA-14). It now upserts: cities on slug, users on email, hotels, attractions
// and restaurants on their literal seed ids, all inside one transaction.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { spawnSync } from 'node:child_process';

const prisma = new PrismaClient();
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);

function assertLocalDatabase(): void {
  const url = process.env.DATABASE_URL;
  if (!url) {throw new Error('DATABASE_URL is not set: the database tests need a throwaway local Postgres');}
  const host = new URL(url).hostname;
  if (!LOCAL_HOSTS.has(host)) {throw new Error(`Refusing to run database tests against "${host}"`);}
}

const seed = () => {
  const result = spawnSync('npx', ['tsx', 'prisma/seed.ts'], {
    encoding: 'utf8',
    env: { ...process.env, ALLOW_PROD_SEED: 'true' },
  });
  return result;
};

beforeAll(() => {
  assertLocalDatabase();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('seeding twice leaves the same rows', () => {
  it('seeding twice leaves the same rows', async () => {
    await prisma.$executeRawUnsafe(
      'TRUNCATE "User","City","Hotel","Attraction","Restaurant","Review","Booking","Payment" RESTART IDENTITY CASCADE'
    );

    const first = seed();
    expect(first.status, first.stderr).toBe(0);

    const counts = async () => ({
      users: await prisma.user.count(),
      cities: await prisma.city.count(),
      hotels: await prisma.hotel.count(),
      attractions: await prisma.attraction.count(),
      restaurants: await prisma.restaurant.count(),
    });
    const afterFirst = await counts();

    const second = seed();
    expect(second.status, second.stderr).toBe(0);
    const afterSecond = await counts();

    expect(afterSecond).toEqual(afterFirst);

    // And nothing was duplicated under a different id: no city name twice.
    const names = await prisma.city.groupBy({ by: ['name'], _count: { _all: true } });
    expect(names.filter((row) => row._count._all > 1)).toEqual([]);

    // The room types kept their identity too.
    const hotel = await prisma.hotel.findFirstOrThrow({ where: { id: { startsWith: 'seed-hotel-' } } });
    const roomTypes = hotel.roomTypes as { id?: string }[];
    expect(roomTypes.every((room) => typeof room.id === 'string')).toBe(true);
  }, 120_000);
});
