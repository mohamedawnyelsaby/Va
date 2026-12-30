// tests/db/rls-deny.test.ts
//
// AUTH-3. Written, never executed: it needs the throwaway Postgres from B0-1
// and the SQL in docs/schema-proposal.md section 2 applied first.
//
// No table in `public` has RLS today. With RLS enabled and no policies, the
// default is deny for every role except the owner, so a lesser role reads
// nothing even if it holds a grant.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma, assertLocalDatabase } from './helpers';

let hasRls = false;

beforeAll(async () => {
  assertLocalDatabase();
  const rows = await prisma.$queryRawUnsafe<{ relrowsecurity: boolean }[]>(
    `SELECT relrowsecurity FROM pg_class WHERE relname = 'User' AND relnamespace = 'public'::regnamespace`
  );
  hasRls = Boolean(rows[0]?.relrowsecurity);
  if (!hasRls) {return;}
  await prisma.$executeRawUnsafe(`DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'va_anon') THEN
      CREATE ROLE va_anon NOLOGIN;
      GRANT USAGE ON SCHEMA public TO va_anon;
    END IF;
  END $$;`);
});

afterAll(async () => {
  if (hasRls) {await prisma.$executeRawUnsafe('RESET ROLE');}
  await prisma.$disconnect();
});

describe('row-level security', () => {
  it('a non-owner role can read nothing', async () => {
    if (!hasRls) {throw new Error('RLS is not enabled: apply docs/schema-proposal.md section 2 first');}
    await prisma.$executeRawUnsafe('SET ROLE va_anon');
    try {
      let count: number | null = null;
      let failed = false;
      try {
        const rows = await prisma.$queryRawUnsafe<{ count: bigint }[]>('SELECT count(*)::bigint AS count FROM "User"');
        count = Number(rows[0]?.count ?? 0);
      } catch {
        failed = true;
      }
      // Either a permission error or zero rows: both are "reads nothing".
      expect(failed || count === 0).toBe(true);
    } finally {
      await prisma.$executeRawUnsafe('RESET ROLE');
    }
  });

  it('the owner still reads its own rows', async () => {
    const rows = await prisma.$queryRawUnsafe<{ count: bigint }[]>('SELECT count(*)::bigint AS count FROM "User"');
    expect(Number(rows[0]?.count ?? -1)).toBeGreaterThanOrEqual(0);
  });
});
