// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { NextRequest } from 'next/server';

const m = vi.hoisted(() => ({
  verifyPiUser: vi.fn(),
  captureException: vi.fn(),
  userFindUnique: vi.fn(),
  txUpsert: vi.fn(),
  getVerifiedToken: vi.fn(),
  issueSessionTokenForUser: vi.fn(),
}));

vi.mock('@/lib/logger', () => ({ logger: { log: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock('@/lib/rate-limit', () => ({
  checkRateLimit: vi.fn().mockResolvedValue(null),
  getClientId: () => '1.2.3.4',
}));
vi.mock('@/lib/monitoring/sentry', () => ({
  captureException: m.captureException,
  captureMessage: vi.fn(),
}));
vi.mock('@/lib/pi-network/platform-api', () => ({ verifyPiUser: m.verifyPiUser }));
vi.mock('@/lib/pi-network/verified-token-cache', () => ({
  getVerifiedToken: m.getVerifiedToken,
  rememberVerifiedToken: vi.fn(),
}));
// The token itself is covered by src/lib/auth/session.test.ts; here we only
// check that a verified user gets one, and that a refused one gets none.
vi.mock('@/lib/auth/session', () => ({ issueSessionTokenForUser: m.issueSessionTokenForUser }));
vi.mock('@/lib/db', () => ({
  TX_MAX_WAIT_MS: 10_000, TX_TIMEOUT_MS: 15_000, prisma: {
    securityLog: { create: vi.fn().mockResolvedValue({}) },
    user: { findUnique: m.userFindUnique },
    $transaction: (fn: (t: unknown) => unknown) =>
      fn({
        user: { upsert: m.txUpsert },
        auditLog: { create: vi.fn() },
        securityLog: { create: vi.fn() },
      }),
  },
}));

import { POST } from '@/app/api/auth/pi/verify/route';
import { checkRateLimit } from '@/lib/rate-limit';

const call = () =>
  POST(
    new Request('http://localhost/api/auth/pi/verify', {
      method: 'POST',
      body: JSON.stringify({ accessToken: 'tok', uid: 'pi_1' }),
    }) as unknown as NextRequest
  );

beforeEach(() => {
  vi.clearAllMocks();
  m.userFindUnique.mockResolvedValue(null);
  m.txUpsert.mockResolvedValue({ id: 'u1' });
  m.getVerifiedToken.mockReturnValue(null);
  m.issueSessionTokenForUser.mockResolvedValue('signed.session.token');
});

describe('POST /api/auth/pi/verify', () => {
  it('uses the dedicated piVerify rate-limit tier', async () => {
    m.verifyPiUser.mockResolvedValue({ uid: 'pi_1', username: 'a' });
    await call();
    expect(checkRateLimit).toHaveBeenCalledWith(expect.anything(), 'piVerify');
  });

  it('answers 401 for a token Pi rejected, and does not report it to Sentry', async () => {
    m.verifyPiUser.mockRejectedValue(new Error('Invalid Pi access token'));
    const res = await call();
    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ code: 'PiVerifyFailed' });
    expect(m.captureException).not.toHaveBeenCalled();
  });

  it('answers 503 when Pi is unavailable, and does not report it to Sentry', async () => {
    m.verifyPiUser.mockRejectedValue(new Error('Pi service unavailable'));
    const res = await call();
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ code: 'PiServiceUnavailable' });
    expect(m.captureException).not.toHaveBeenCalled();
  });

  it('still reports unexpected failures to Sentry and answers 500', async () => {
    m.verifyPiUser.mockRejectedValue(new Error('boom'));
    const res = await call();
    expect(res.status).toBe(500);
    expect(await res.json()).toMatchObject({ code: 'PiServerError' });
    expect(m.captureException).toHaveBeenCalledTimes(1);
  });

  it('refuses a deactivated account with 403 and does not touch it', async () => {
    m.verifyPiUser.mockResolvedValue({ uid: 'pi_1', username: 'a' });
    m.userFindUnique.mockResolvedValue({ isActive: false });
    const res = await call();
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ code: 'AccountInactive' });
    expect(m.txUpsert).not.toHaveBeenCalled();
  });

  it('verifies an active account', async () => {
    m.verifyPiUser.mockResolvedValue({ uid: 'pi_1', username: 'a' });
    m.userFindUnique.mockResolvedValue({ isActive: true });
    const res = await call();
    expect(res.status).toBe(200);
    expect((await res.json()).verified).toBe(true);
  });
});

describe('POST /api/auth/pi/verify — the session token in the body', () => {
  it('returns a signed session token for the verified user', async () => {
    m.verifyPiUser.mockResolvedValue({ uid: 'pi_1', username: 'a' });
    m.userFindUnique.mockResolvedValue({ isActive: true });

    const res = await call();
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.sessionToken).toBe('signed.session.token');
    expect(m.issueSessionTokenForUser).toHaveBeenCalledWith(expect.objectContaining({ id: 'u1' }));
    // The response carries a credential: never cache it.
    expect(res.headers.get('Cache-Control')).toContain('no-store');
  });

  it('returns one on the cache-hit path too (the log line from the report)', async () => {
    m.getVerifiedToken.mockReturnValue({ uid: 'pi_1', username: 'a' });
    m.userFindUnique.mockResolvedValue({ id: 'u1', role: 'user', tier: 'free', password: null, isActive: true });

    const res = await call();
    const body = await res.json();

    expect(body.cached).toBe(true);
    expect(body.sessionToken).toBe('signed.session.token');
    expect(res.headers.get('Cache-Control')).toContain('no-store');
  });

  it('does not issue a token for an inactive account on the cache-hit path', async () => {
    m.getVerifiedToken.mockReturnValue({ uid: 'pi_1', username: 'a' });
    m.userFindUnique.mockResolvedValue({ id: 'u1', isActive: false });

    const body = await (await call()).json();

    expect(body.cached).toBe(true);
    expect(body.sessionToken).toBeUndefined();
    expect(m.issueSessionTokenForUser).not.toHaveBeenCalled();
  });

  it('omits the token when signing is not configured, without failing verification', async () => {
    m.verifyPiUser.mockResolvedValue({ uid: 'pi_1', username: 'a' });
    m.userFindUnique.mockResolvedValue({ isActive: true });
    m.issueSessionTokenForUser.mockResolvedValue(null);

    const res = await call();
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.verified).toBe(true);
    expect(body.sessionToken).toBeUndefined();
  });
});
