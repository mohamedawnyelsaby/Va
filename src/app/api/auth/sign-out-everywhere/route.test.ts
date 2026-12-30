// @vitest-environment node
//
// "Sign out everywhere" (User.sessionVersion). One counter on the user row ends
// every session: this route increments it, and both transports refuse a
// session whose number is older. What this file pins: it needs a session, it
// is limited per account rather than per IP, it answers with the new number,
// and a failure changes nothing.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';

const m = vi.hoisted(() => ({
  getSession: vi.fn(),
  userUpdate: vi.fn(),
  checkRateLimit: vi.fn(),
}));

vi.mock('@/lib/auth/session', () => ({ getSession: m.getSession }));
vi.mock('@/lib/db', () => ({ TX_MAX_WAIT_MS: 10_000, TX_TIMEOUT_MS: 15_000, prisma: { user: { update: m.userUpdate } } }));
vi.mock('@/lib/rate-limit', () => ({ checkRateLimit: m.checkRateLimit }));
vi.mock('@/lib/logger', () => ({ logger: { log: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

import { POST } from '@/app/api/auth/sign-out-everywhere/route';

const post = () =>
  POST(new NextRequest('https://va.pi/api/auth/sign-out-everywhere', { method: 'POST' }));

beforeEach(() => {
  vi.clearAllMocks();
  m.getSession.mockResolvedValue({ user: { id: 'u1' } });
  m.userUpdate.mockResolvedValue({ sessionVersion: 1 });
  m.checkRateLimit.mockResolvedValue(null);
});

describe('POST /api/auth/sign-out-everywhere', () => {
  it('refuses a request with no session and changes nothing', async () => {
    m.getSession.mockResolvedValue(null);
    expect((await post()).status).toBe(401);
    expect(m.userUpdate).not.toHaveBeenCalled();
  });

  it('increments the version and answers with the new one', async () => {
    const res = await post();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ sessionVersion: 1 });
    expect(m.userUpdate).toHaveBeenCalledWith({
      where: { id: 'u1' },
      data: { sessionVersion: { increment: 1 } },
      select: { sessionVersion: true },
    });
    // A destructive action is never cached.
    expect(res.headers.get('Cache-Control')).toContain('no-store');
  });

  it('limits per account, not per IP: Pi users share carrier addresses', async () => {
    await post();
    const [request, tier, key] = m.checkRateLimit.mock.calls[0];
    expect(request).toBeInstanceOf(NextRequest);
    expect(tier).toBe('auth');
    expect(key).toBe('sign-out-everywhere:u1');
  });

  it('does not bump the version when the limit refuses the request', async () => {
    m.checkRateLimit.mockResolvedValue(NextResponse.json({ error: 'Too many requests' }, { status: 429 }));
    expect((await post()).status).toBe(429);
    expect(m.userUpdate).not.toHaveBeenCalled();
  });

  it('answers 500 and bumps nothing when the write fails', async () => {
    m.userUpdate.mockRejectedValue(new Error('db down'));
    expect((await post()).status).toBe(500);
  });
});
