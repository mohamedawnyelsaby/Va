// tests/db/a2u-lock.test.ts
//
// WRITTEN, NEVER EXECUTED. This box has no Postgres, so not one line of this file
// has run. It needs the throwaway database from fix/t99-0 (B0-1) with
// DATABASE_URL pointing at it. It is listed under "written, never executed" in
// STATE.md until it runs.
//
// PAY-10's fix serialises A2U sends with pg_advisory_xact_lock(hashtext(
// 'va-a2u-send')) inside the transaction that wraps the send. The unit test
// (src/lib/pi-network/a2u.lock.test.ts) proves the code asks for the lock; this
// one proves Postgres actually holds it and that a second send waits, which is
// the thing that was wrong before: two instances could send at once.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const other = new PrismaClient();

const KEY = 'va-a2u-send';
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);

function assertLocalDatabase(): void {
  const url = process.env.DATABASE_URL;
  if (!url) {throw new Error('DATABASE_URL is not set: the database tests need a throwaway local Postgres');}
  const host = new URL(url).hostname;
  if (!LOCAL_HOSTS.has(host)) {throw new Error(`Refusing to run database tests against "${host}"`);}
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

afterAll(async () => {
  await prisma.$disconnect();
  await other.$disconnect();
});

describe('two sends in two transactions serialise on the advisory lock', () => {
  it('holds the lock for the first send and makes the second wait', async () => {
    const before = await grantedAdvisoryLocks();

    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });

    const first = prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(hashtext($1))', KEY);
      await gate;
    });

    let held = before;
    for (let i = 0; i < 50 && held === before; i++) {
      await new Promise((r) => setTimeout(r, 20));
      held = await grantedAdvisoryLocks();
    }
    expect(held).toBeGreaterThan(before);

    const second = other.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET LOCAL statement_timeout = '1200ms'");
      await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(hashtext($1))', KEY);
      return 'sent';
    });

    // It waited on the held lock; anything else means the lock was not there.
    await expect(second).rejects.toThrow(/statement timeout|canceling statement/i);

    release();
    await first;
  }, 20_000);

  it('does not block a lock on a different key', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });

    const holder = prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(hashtext($1))', KEY);
      await gate;
    });

    await new Promise((r) => setTimeout(r, 100));

    const unrelated = other.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET LOCAL statement_timeout = '1200ms'");
      await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(hashtext($1))', 'va-unrelated');
      return 'acquired';
    });

    await expect(unrelated).resolves.toBe('acquired');

    release();
    await holder;
  }, 20_000);
});
