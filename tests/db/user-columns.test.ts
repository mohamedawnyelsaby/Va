// tests/db/user-columns.test.ts
//
// AUTH-10. Written, never executed: it needs the throwaway Postgres from B0-1
// and the SQL in docs/schema-proposal.md section 3 applied first.
//
// `User.piAccessToken` is declared in the schema and used by nothing. It is
// dropped so a live Pi access token cannot end up at rest in a column nobody
// reads.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma, assertLocalDatabase } from './helpers';

beforeAll(() => {
  assertLocalDatabase();
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('the User table', () => {
  it('has no piAccessToken column', async () => {
    const rows = await prisma.$queryRawUnsafe<{ column_name: string }[]>(
      `SELECT column_name FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'User' AND column_name = 'piAccessToken'`
    );
    expect(rows).toEqual([]);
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
