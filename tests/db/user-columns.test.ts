// tests/db/user-columns.test.ts
//
// AUTH-10, in its deferred state (B1).
//
// `User.piAccessToken` is declared in the schema and used by nothing, and the
// migration that drops it is approved and written: it sits in
// docs/pending-migrations/ because it cannot ship with the release that removes
// the field. The previous build's client names the column in every full-row User
// write, Pi sign-in among them, so the drop has to follow that release.
//
// So this file asserts the state the database is really in: the column still
// exists, it is nullable, and nothing holds a token. That is the evidence the
// drop is safe when its turn comes - and it fails the day a row gets a token,
// which is the day the drop would destroy one.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma, assertLocalDatabase } from './helpers';

beforeAll(() => {
  assertLocalDatabase();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('the User table', () => {
  it('still has the piAccessToken column, nullable, with nothing in it', async () => {
    const rows = await prisma.$queryRawUnsafe<{ column_name: string; is_nullable: string }[]>(
      `SELECT column_name, is_nullable FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'User' AND column_name = 'piAccessToken'`
    );
    // Present until 0003 ships: that is the deferred state, not a regression.
    expect(rows).toHaveLength(1);
    expect(rows[0].is_nullable).toBe('YES');

    const holders = await prisma.$queryRawUnsafe<{ count: bigint }[]>(
      `SELECT count(*)::bigint AS count FROM "User" WHERE "piAccessToken" IS NOT NULL`
    );
    // The drop destroys whatever is here. Zero is the only safe number.
    expect(Number(holders[0].count)).toBe(0);
  });

  it('still has the columns the app reads', async () => {
    const rows = await prisma.$queryRawUnsafe<{ column_name: string }[]>(
      `SELECT column_name FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'User'`
    );
    const names = rows.map((r) => r.column_name);
    for (const column of ['id', 'email', 'name', 'role', 'tier', 'isActive', 'sessionVersion']) {
      expect(names).toContain(column);
    }
  });
});
