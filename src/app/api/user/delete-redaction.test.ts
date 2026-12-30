// @vitest-environment node
//
// A5, the route. DELETE /api/user went straight to prisma.user.delete: the
// cascade nulls userId on SecurityLog/AuditLog, so the rows stay behind
// carrying the Pi uid and username in their JSON, and the settings page
// promised the account was gone. The delete now scrubs those rows in the same
// transaction, before the cascade, and only then removes the user.
//
// The first version of this fix wrote one UPDATE per row inside an interactive
// transaction, which is what the 2,000-row test below exists to prevent: the
// cost grew with the account's log count until Prisma's 5s default killed the
// transaction, so the accounts that had used the app longest could never be
// deleted. The scrub is now one UPDATE per table.
//
// Mocks only. No database, and no real account, is touched.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { NextRequest } from 'next/server';

const m = vi.hoisted(() => ({
  paymentCount: vi.fn(),
  // AUTH-6: the delete counts live bookings before it runs.
  bookingCount: vi.fn(),
  userDelete: vi.fn(),
  securityFindMany: vi.fn(),
  auditFindMany: vi.fn(),
  executeRaw: vi.fn(),
  // Present so this file also runs against the first version of the fix, where
  // the scrub was one update per row: the 2,000-row test then fails on the
  // number of writes rather than on a missing mock.
  rowUpdate: vi.fn(),
  transactionOptions: [] as unknown[],
  order: [] as string[],
}));

const tx = {
  securityLog: {
    findMany: (...a: unknown[]) => { m.order.push('security.findMany'); return m.securityFindMany(...a); },
    update: (...a: unknown[]) => { m.order.push('security.update'); return m.rowUpdate(...a); },
  },
  auditLog: {
    findMany: (...a: unknown[]) => { m.order.push('audit.findMany'); return m.auditFindMany(...a); },
    update: (...a: unknown[]) => { m.order.push('audit.update'); return m.rowUpdate(...a); },
  },
  $executeRaw: (...a: unknown[]) => { m.order.push('executeRaw'); return m.executeRaw(...a); },
  user: {
    delete: (...a: unknown[]) => { m.order.push('user.delete'); return m.userDelete(...a); },
  },
};

vi.mock('next-auth', () => ({
  getServerSession: vi.fn().mockResolvedValue({ user: { id: 'u1' } }),
}));
vi.mock('@/lib/auth/options', () => ({ authOptions: {} }));
vi.mock('@/lib/db', () => ({
  TX_MAX_WAIT_MS: 10_000, TX_TIMEOUT_MS: 15_000, prisma: {
    payment: { count: m.paymentCount },
    booking: { count: m.bookingCount },
    user: { delete: m.userDelete },
    securityLog: { findMany: m.securityFindMany },
    auditLog: { findMany: m.auditFindMany },
    $executeRaw: m.executeRaw,
    $transaction: async (fn: (client: unknown) => Promise<unknown>, options?: unknown) => {
      m.transactionOptions.push(options);
      return fn(tx);
    },
  },
}));

import { DELETE } from '@/app/api/user/route';

const del = () =>
  DELETE(
    new Request('http://localhost/api/user', {
      method: 'DELETE',
      body: JSON.stringify({ confirm: 'DELETE' }),
    }) as unknown as NextRequest
  );

const SECURITY_ROW = {
  id: 'sl1',
  metadata: { requestId: 'r1', username: 'pioneer_9f2', verificationTime: 41 },
};

const AUDIT_ROW = {
  id: 'al1',
  changes: JSON.stringify({
    username: 'pioneer_9f2',
    uid: 'pi-uid-123',
    verifiedAt: '2026-12-28T09:00:00.000Z',
  }),
};

/** The composed SQL Prisma would send: its text and its flattened parameters. */
const statement = (call: number) => {
  const [sql] = m.executeRaw.mock.calls[call];
  return { text: (sql as { sql: string }).sql, values: (sql as { values: unknown[] }).values };
};

const manyRows = (count: number) =>
  Array.from({ length: count }, (_, i) => ({
    id: `sl${i}`,
    metadata: { requestId: `r${i}`, username: `pioneer_${i}`, verificationTime: i },
  }));

beforeEach(() => {
  vi.clearAllMocks();
  m.order.length = 0;
  m.transactionOptions.length = 0;
  m.paymentCount.mockResolvedValue(0);
  m.bookingCount.mockResolvedValue(0);
  m.userDelete.mockResolvedValue({});
  m.executeRaw.mockResolvedValue(1);
  m.rowUpdate.mockResolvedValue({});
  m.securityFindMany.mockResolvedValue([SECURITY_ROW]);
  m.auditFindMany.mockResolvedValue([AUDIT_ROW]);
});

describe('DELETE /api/user scrubs the Pi identity out of the audit trail', () => {
  it('replaces the username in SecurityLog.metadata and keeps the rest of the row', async () => {
    const res = await del();

    expect(res.status).toBe(200);
    const { text, values } = statement(0);
    expect(text).toContain('UPDATE "SecurityLog"');
    expect(text).toContain('metadata');
    expect(values).toContain('sl1');
    const payload = values.find((v) => typeof v === 'string' && v.includes('verificationTime')) as string;
    expect(JSON.parse(payload)).toEqual({ requestId: 'r1', username: '[deleted]', verificationTime: 41 });
    expect(JSON.stringify(values)).not.toContain('pioneer_9f2');
  });

  it('replaces the uid and username in AuditLog.changes and keeps the timestamp', async () => {
    await del();

    const { text, values } = statement(1);
    expect(text).toContain('UPDATE "AuditLog"');
    expect(text).toContain('changes');
    const payload = values.find((v) => typeof v === 'string' && v.includes('verifiedAt')) as string;
    expect(JSON.parse(payload)).toEqual({
      username: '[deleted]',
      uid: '[deleted]',
      verifiedAt: '2026-12-28T09:00:00.000Z',
    });
    // only the identity values are rewritten: the statement sets one column
    expect(text).not.toMatch(/DELETE|entityType|action/);
  });

  it('scrubs before the user row is deleted, so the rows can still be found by userId', async () => {
    await del();

    expect(m.securityFindMany.mock.calls[0][0].where).toEqual({ userId: 'u1' });
    expect(m.auditFindMany.mock.calls[0][0].where).toEqual({ userId: 'u1' });
    expect(m.order.indexOf('user.delete')).toBeGreaterThan(m.order.indexOf('executeRaw'));
    expect(m.order.filter((s) => s === 'executeRaw')).toHaveLength(2);
  });

  it('runs inside a transaction with an explicit ceiling, below the route maxDuration', async () => {
    await del();

    expect(m.transactionOptions[0]).toEqual({ maxWait: 5_000, timeout: 20_000 });
  });

  it('handles 2,000 log rows with a fixed number of statements, not one per row', async () => {
    m.securityFindMany.mockResolvedValue(manyRows(2_000));
    m.auditFindMany.mockResolvedValue(
      Array.from({ length: 2_000 }, (_, i) => ({
        id: `al${i}`,
        changes: JSON.stringify({ username: `pioneer_${i}`, uid: `uid-${i}` }),
      }))
    );

    const res = await del();

    expect(res.status).toBe(200);
    // two reads, one UPDATE per table, one delete — the row count does not add statements
    expect(m.order.filter((s) => s === 'executeRaw')).toHaveLength(2);
    // and no per-row write: this is the assertion the first version failed
    expect(m.rowUpdate).not.toHaveBeenCalled();
    expect(m.order.filter((s) => s === 'user.delete')).toHaveLength(1);
    // and every row's identity went with the single statement
    const { values } = statement(0);
    expect(values.filter((v) => typeof v === 'string' && v.includes('[deleted]'))).toHaveLength(2_000);
  });

  it('does not write to a table whose rows carry no identity', async () => {
    m.securityFindMany.mockResolvedValue([{ id: 'sl2', metadata: { requestId: 'r2', verificationTime: 9 } }]);
    m.auditFindMany.mockResolvedValue([
      { id: 'al2', changes: JSON.stringify({ event: 'payment_completed' }) },
    ]);

    const res = await del();

    expect(res.status).toBe(200);
    expect(m.executeRaw).not.toHaveBeenCalled();
    expect(m.userDelete).toHaveBeenCalledWith({ where: { id: 'u1' } });
  });

  it('still refuses an account with payment history, without scrubbing anything', async () => {
    m.paymentCount.mockResolvedValue(1);

    const res = await del();

    expect(res.status).toBe(409);
    expect(m.executeRaw).not.toHaveBeenCalled();
    expect(m.userDelete).not.toHaveBeenCalled();
  });
});
