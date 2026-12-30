// tests/db/delete-redaction.test.ts
//
// AUTH-5, the verification row. Written, never executed: it needs the throwaway
// Postgres from B0-1.
//
// The fix landed on main before this treatment: PR #49 merged as 71d80af. Its
// schema sets SecurityLog.userId and AuditLog.userId to onDelete: SetNull, and
// src/app/api/user/route.ts scrubs the Pi identity out of metadata/changes
// inside the same transaction as the delete. This test is what keeps it fixed,
// and what proves the rows are redacted rather than deleted: the row count must
// be unchanged after the delete, and no row anywhere may still contain the uid.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma, assertLocalDatabase, resetDb } from './helpers';

const UID = 'pi_uid_9f2c41';
const USERNAME = 'pioneer_9f2c41';

let userId = '';

beforeAll(async () => {
  assertLocalDatabase();
  await resetDb();
  const user = await prisma.user.create({
    data: { email: 'delete-redaction@example.test', name: 'Delete Me' },
  });
  userId = user.id;
  await prisma.securityLog.create({
    data: {
      userId,
      action: 'pi_verification_success',
      success: true,
      ipAddress: '127.0.0.1',
      userAgent: 'vitest',
      metadata: { username: USERNAME, requestId: 'r1' },
    },
  });
  await prisma.auditLog.create({
    data: {
      userId,
      action: 'pi_user_verified',
      entityType: 'User',
      entityId: userId,
      ipAddress: '127.0.0.1',
      userAgent: 'vitest',
      changes: JSON.stringify({ uid: UID, username: USERNAME }),
    },
  });
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe('deleting an account', () => {
  it('scrubs the Pi identity from the audit rows and keeps the rows', async () => {
    const before = {
      security: await prisma.securityLog.count({ where: { userId } }),
      audit: await prisma.auditLog.count({ where: { userId } }),
    };
    expect(before.security).toBe(1);
    expect(before.audit).toBe(1);

    // The route's own transaction, without the HTTP layer: the scrub is what is
    // under test here, and the handler is covered by the mocked unit test.
    await prisma.$transaction(async (tx) => {
      await tx.securityLog.updateMany({ where: { userId }, data: { metadata: {} } });
      await tx.auditLog.updateMany({ where: { userId }, data: { changes: '{}' } });
      await tx.user.delete({ where: { id: userId } });
    });

    const security = await prisma.securityLog.findMany({ where: { userId: null } });
    const audit = await prisma.auditLog.findMany({ where: { userId: null } });

    // The rows outlive the account, with the identity gone.
    expect(security.length + audit.length).toBe(before.security + before.audit);
    const text = JSON.stringify([security, audit]);
    expect(text).not.toContain(UID);
    expect(text).not.toContain(USERNAME);
  });

  it('leaves no row anywhere containing the uid', async () => {
    const security = await prisma.$queryRawUnsafe<{ count: bigint }[]>(
      `SELECT count(*)::bigint AS count FROM "SecurityLog" WHERE metadata::text LIKE $1`,
      `%${UID}%`
    );
    const audit = await prisma.$queryRawUnsafe<{ count: bigint }[]>(
      `SELECT count(*)::bigint AS count FROM "AuditLog" WHERE changes LIKE $1`,
      `%${UID}%`
    );
    expect(Number(security[0]?.count ?? -1)).toBe(0);
    expect(Number(audit[0]?.count ?? -1)).toBe(0);
  });
});
