// @vitest-environment node
//
// AUTH-6: deleting an account needs a fresh sign-in, and cannot take a live
// booking with it. Before this, any session however old could delete the
// account, and the schema cascade took confirmed bookings and refund requests
// with it - a person deleting their account silently cancelled travel they had
// paid for.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { NextRequest } from 'next/server';

const m = vi.hoisted(() => ({
  getSession: vi.fn(),
  paymentCount: vi.fn(),
  bookingCount: vi.fn(),
  userDelete: vi.fn(),
  securityFindMany: vi.fn(),
  auditFindMany: vi.fn(),
  executeRaw: vi.fn(),
}));

vi.mock('@/lib/auth/session', () => ({ getSession: m.getSession }));
vi.mock('@/lib/db', () => {
  const tx = {
    securityLog: { findMany: m.securityFindMany },
    auditLog: { findMany: m.auditFindMany },
    $executeRaw: m.executeRaw,
    user: { delete: m.userDelete },
  };
  return {
    TX_MAX_WAIT_MS: 10_000,
    TX_TIMEOUT_MS: 15_000,
    prisma: {
      payment: { count: m.paymentCount },
      booking: { count: m.bookingCount },
      user: { delete: m.userDelete },
      securityLog: { findMany: m.securityFindMany },
      auditLog: { findMany: m.auditFindMany },
      $executeRaw: m.executeRaw,
      $transaction: async (fn: (client: typeof tx) => Promise<unknown>) => fn(tx),
    },
  };
});

import { DELETE } from '@/app/api/user/route';

const TTL_MS = 12 * 60 * 60 * 1000;

/** A session minted `ageMs` ago, in the shape getSession() returns. */
const sessionMinted = (ageMs: number) => ({
  user: { id: 'u1' },
  expires: new Date(Date.now() + TTL_MS - ageMs).toISOString(),
});

const del = () =>
  DELETE(
    new Request('http://localhost/api/user', {
      method: 'DELETE',
      body: JSON.stringify({ confirm: 'DELETE' }),
    }) as unknown as NextRequest
  );

beforeEach(() => {
  vi.clearAllMocks();
  m.getSession.mockResolvedValue(sessionMinted(0));
  m.paymentCount.mockResolvedValue(0);
  m.bookingCount.mockResolvedValue(0);
  m.userDelete.mockResolvedValue({});
  m.securityFindMany.mockResolvedValue([]);
  m.auditFindMany.mockResolvedValue([]);
});

describe('DELETE /api/user: fresh authentication', () => {
  it('refuses a session minted ten minutes ago, with the flag the page acts on', async () => {
    m.getSession.mockResolvedValue(sessionMinted(10 * 60 * 1000));

    const res = await del();

    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ reauth: true });
    expect(m.userDelete).not.toHaveBeenCalled();
    expect(m.bookingCount).not.toHaveBeenCalled();
  });

  it('accepts a session minted a minute ago', async () => {
    m.getSession.mockResolvedValue(sessionMinted(60 * 1000));

    const res = await del();

    expect(res.status).toBe(200);
    expect(m.userDelete).toHaveBeenCalledWith({ where: { id: 'u1' } });
  });
});

describe('DELETE /api/user: live obligations', () => {
  it('refuses an account with a confirmed booking, naming the count', async () => {
    m.bookingCount.mockResolvedValue(2);

    const res = await del();

    expect(res.status).toBe(409);
    expect((await res.json()).liveBookings).toBe(2);
    expect(m.userDelete).not.toHaveBeenCalled();
    // The count is scoped to this account and to the live statuses.
    const where = m.bookingCount.mock.calls[0][0].where;
    expect(where.userId).toBe('u1');
    expect(where.status.in).toEqual(['confirmed', 'refund_requested']);
  });

  it('deletes an account whose bookings are all finished', async () => {
    m.bookingCount.mockResolvedValue(0);

    const res = await del();

    expect(res.status).toBe(200);
    expect(m.userDelete).toHaveBeenCalled();
  });

  it('keeps the payment-trail guard in front of the delete', async () => {
    m.paymentCount.mockResolvedValue(1);

    const res = await del();

    expect(res.status).toBe(409);
    expect(m.userDelete).not.toHaveBeenCalled();
  });
});
