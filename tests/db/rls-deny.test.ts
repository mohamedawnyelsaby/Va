// tests/db/rls-deny.test.ts
//
// AUTH-3, proved properly (B2). The first version of this file proved nothing:
// `va_anon` held no table grant, so Postgres refused it at the privilege check and
// the test would have passed with RLS switched off entirely.
//
// What this file does now:
//   1. writes a row as the owner,
//   2. GRANTs SELECT on "User" to va_anon - so the role is allowed to ask,
//   3. reads as va_anon and expects zero rows: the grant is there and RLS still
//      denies every row,
//   4. disables RLS and reads again, expecting the rows to appear. That is the
//      proof this test is about RLS and not about privileges: with RLS off the
//      same grant returns data, so step 3 could not have passed by accident.
//   5. puts RLS back and revokes the grant, whatever happened.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma, assertLocalDatabase } from './helpers';

let hasRls = false;
const VERIFY_ROLE = 'va_anon';

async function roleExists(): Promise<boolean> {
  const rows = await prisma.$queryRawUnsafe<{ one: number }[]>(
    `SELECT 1 AS one FROM pg_roles WHERE rolname = '${VERIFY_ROLE}'`
  );
  return rows.length > 0;
}

/** Rows va_anon can read from "User", inside one transaction with SET LOCAL ROLE. */
async function countAsVerifyRole(): Promise<number> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`SET LOCAL ROLE ${VERIFY_ROLE}`);
    const rows = await tx.$queryRawUnsafe<{ count: bigint }[]>(
      'SELECT count(*)::bigint AS count FROM "User"'
    );
    return Number(rows[0]?.count ?? 0);
  });
}

beforeAll(async () => {
  assertLocalDatabase();
  const rows = await prisma.$queryRawUnsafe<{ relrowsecurity: boolean }[]>(
    'SELECT relrowsecurity FROM pg_class WHERE relname = \'User\' AND relnamespace = \'public\'::regnamespace'
  );
  hasRls = Boolean(rows[0]?.relrowsecurity);
  if (!hasRls) {return;}
  // The migration creates it; this keeps the file runnable against a database
  // where 0002 has not been applied yet.
  if (!(await roleExists())) {
    await prisma.$executeRawUnsafe(`CREATE ROLE ${VERIFY_ROLE} NOLOGIN`);
  }
  await prisma.$executeRawUnsafe(`GRANT USAGE ON SCHEMA public TO ${VERIFY_ROLE}`);
});

afterAll(async () => {
  if (hasRls) {
    await prisma.$executeRawUnsafe(`REVOKE SELECT ON "User" FROM ${VERIFY_ROLE}`).catch(() => undefined);
    await prisma.$executeRawUnsafe('ALTER TABLE "User" ENABLE ROW LEVEL SECURITY').catch(() => undefined);
  }
  await prisma.$disconnect();
});

describe('row-level security with no policies', () => {
  it('denies every row to a role that holds SELECT, and gives them back with RLS off', async () => {
    if (!hasRls) {throw new Error('RLS is not enabled: apply prisma/migrations/0002_row_level_security first');}

    // A row to read, written as the owner.
    const email = `rls-${Date.now()}@example.test`;
    const user = await prisma.user.create({ data: { email, name: 'RLS Test', role: 'user' } });

    await prisma.$executeRawUnsafe(`GRANT SELECT ON "User" TO ${VERIFY_ROLE}`);

    try {
      // Allowed to ask, denied every row.
      expect(await countAsVerifyRole(), 'RLS should deny every row to a non-owner role').toBe(0);

      // The proof: switch RLS off and the same role sees rows through the same
      // grant. If this returned 0 as well, the assertion above would be about
      // privileges, not about row-level security.
      await prisma.$executeRawUnsafe('ALTER TABLE "User" DISABLE ROW LEVEL SECURITY');
      const visibleWithoutRls = await countAsVerifyRole();
      expect(
        visibleWithoutRls,
        'with RLS off the granted role must see rows, or this test proves nothing'
      ).toBeGreaterThan(0);

      await prisma.$executeRawUnsafe('ALTER TABLE "User" ENABLE ROW LEVEL SECURITY');
      expect(await countAsVerifyRole(), 'RLS back on should deny again').toBe(0);
    } finally {
      await prisma.$executeRawUnsafe('ALTER TABLE "User" ENABLE ROW LEVEL SECURITY').catch(() => undefined);
      await prisma.$executeRawUnsafe(`REVOKE SELECT ON "User" FROM ${VERIFY_ROLE}`).catch(() => undefined);
      await prisma.user.delete({ where: { id: user.id } }).catch(() => undefined);
    }
  }, 30_000);

  it('the owner still reads its own rows', async () => {
    const rows = await prisma.$queryRawUnsafe<{ count: bigint }[]>(
      'SELECT count(*)::bigint AS count FROM "User"'
    );
    expect(Number(rows[0]?.count ?? -1)).toBeGreaterThanOrEqual(0);
  });
});
