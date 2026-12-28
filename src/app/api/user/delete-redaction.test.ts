// @vitest-environment node
//
// A5, the route. DELETE /api/user went straight to prisma.user.delete: the
// cascade nulls userId on SecurityLog/AuditLog, so the rows stay behind
// carrying the Pi uid and username in their JSON, and the settings page
// promised the account was gone. The delete now scrubs those rows in the same
// transaction, before the cascade, and only then removes the user.
//
// Mocks only. No database, and no real account, is touched.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { NextRequest } from 'next/server';

const m = vi.hoisted(() => ({
  paymentCount: vi.fn(),
  userDelete: vi.fn(),
  securityFindMany: vi.fn(),
  securityUpdate: vi.fn(),
  auditFindMany: vi.fn(),
  auditUpdate: vi.fn(),
  order: [] as string[],
}));

const tx = {
  securityLog: {
    findMany: (...a: unknown[]) => { m.order.push('security.findMany'); return m.securityFindMany(...a); },
    update: (...a: unknown[]) => { m.order.push('security.update'); return m.securityUpdate(...a); },
  },
  auditLog: {
    findMany: (...a: unknown[]) => { m.order.push('audit.findMany'); return m.auditFindMany(...a); },
    update: (...a: unknown[]) => { m.order.push('audit.update'); return m.auditUpdate(...a); },
  },
  user: {
    delete: (...a: unknown[]) => { m.order.push('user.delete'); return m.userDelete(...a); },
  },
};

vi.mock('next-auth', () => ({
  getServerSession: vi.fn().mockResolvedValue({ user: { id: 'u1' } }),
}));
vi.mock('@/lib/auth/options', () => ({ authOptions: {} }));
vi.mock('@/lib/db', () => ({
  prisma: {
    payment: { count: m.paymentCount },
    user: { delete: m.userDelete },
    securityLog: { findMany: m.securityFindMany, update: m.securityUpdate },
    auditLog: { findMany: m.auditFindMany, update: m.auditUpdate },
    $transaction: async (fn: (client: unknown) => Promise<unknown>) => fn(tx),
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
  action: 'pi_user_verified',
  entityType: 'user',
  entityId: 'u1',
  changes: JSON.stringify({
    username: 'pioneer_9f2',
    uid: 'pi-uid-123',
    verifiedAt: '2026-12-28T09:00:00.000Z',
  }),
};

beforeEach(() => {
  vi.clearAllMocks();
  m.order.length = 0;
  m.paymentCount.mockResolvedValue(0);
  m.userDelete.mockResolvedValue({});
  m.securityUpdate.mockResolvedValue({});
  m.auditUpdate.mockResolvedValue({});
  m.securityFindMany.mockResolvedValue([SECURITY_ROW]);
  m.auditFindMany.mockResolvedValue([AUDIT_ROW]);
});

describe('DELETE /api/user scrubs the Pi identity out of the audit trail', () => {
  it('replaces the username in SecurityLog.metadata and keeps the rest of the row', async () => {
    const res = await del();

    expect(res.status).toBe(200);
    const [args] = m.securityUpdate.mock.calls[0];
    expect(args.where).toEqual({ id: 'sl1' });
    expect(args.data.metadata).toEqual({ requestId: 'r1', username: '[deleted]', verificationTime: 41 });
  });

  it('replaces the uid and username in AuditLog.changes and keeps action, entity and timestamp', async () => {
    await del();

    const [args] = m.auditUpdate.mock.calls[0];
    expect(args.where).toEqual({ id: 'al1' });
    expect(JSON.parse(args.data.changes)).toEqual({
      username: '[deleted]',
      uid: '[deleted]',
      verifiedAt: '2026-12-28T09:00:00.000Z',
    });
    // the audit row itself is not deleted or rewritten: only the identity values
    expect(m.auditUpdate).toHaveBeenCalledTimes(1);
  });

  it('scrubs before the user row is deleted, so the rows can still be found by userId', async () => {
    await del();

    expect(m.securityFindMany.mock.calls[0][0].where).toEqual({ userId: 'u1' });
    expect(m.auditFindMany.mock.calls[0][0].where).toEqual({ userId: 'u1' });
    expect(m.order.indexOf('user.delete')).toBeGreaterThan(m.order.indexOf('security.update'));
    expect(m.order.indexOf('user.delete')).toBeGreaterThan(m.order.indexOf('audit.update'));
  });

  it('does not write to a row that carries no identity', async () => {
    m.securityFindMany.mockResolvedValue([{ id: 'sl2', metadata: { requestId: 'r2', verificationTime: 9 } }]);
    m.auditFindMany.mockResolvedValue([
      { id: 'al2', action: 'pi_webhook_processed', entityType: 'payment', entityId: 'p1', changes: JSON.stringify({ event: 'payment_completed' }) },
    ]);

    const res = await del();

    expect(res.status).toBe(200);
    expect(m.securityUpdate).not.toHaveBeenCalled();
    expect(m.auditUpdate).not.toHaveBeenCalled();
    expect(m.userDelete).toHaveBeenCalledWith({ where: { id: 'u1' } });
  });

  it('still refuses an account with payment history, without scrubbing anything', async () => {
    m.paymentCount.mockResolvedValue(1);

    const res = await del();

    expect(res.status).toBe(409);
    expect(m.securityUpdate).not.toHaveBeenCalled();
    expect(m.auditUpdate).not.toHaveBeenCalled();
    expect(m.userDelete).not.toHaveBeenCalled();
  });
});
