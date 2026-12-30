// @vitest-environment node
//
// The one test that proves the harness itself: the database the suite talks to
// is a throwaway local Postgres named "ci", and seeding then truncating leaves
// nothing behind. If this cannot pass, nothing else in tests/db can be trusted.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma, assertLocalDatabase, resetDb, seedMinimal } from './helpers';

beforeAll(async () => {
  assertLocalDatabase();
  await resetDb();
});

afterAll(async () => {
  await resetDb();
  await prisma.$disconnect();
});

describe('the CI database', () => {
  it('the CI database is a throwaway local Postgres', async () => {
    const rows = await prisma.$queryRaw<{ current_database: string }[]>`SELECT current_database()`;
    expect(rows[0]?.current_database).toBe('ci');

    const seeded = await seedMinimal();
    expect(seeded.bookingId).toBeTruthy();
    expect(await prisma.user.count()).toBe(1);

    await resetDb();
    expect(await prisma.user.count()).toBe(0);
  });
});
