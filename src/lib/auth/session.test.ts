// @vitest-environment node
//
// Server-side session resolution. The defect being fixed: Pi verification
// succeeded and the session did not persist because the browser refused the
// third-party cookie. The header path has to be a real session - same
// revocation rules as the cookie - and the cookie path has to keep working
// exactly as before.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const m = vi.hoisted(() => ({
  getServerSession: vi.fn(),
  findUnique: vi.fn(),
  header: vi.fn(),
}));

vi.mock('next-auth', () => ({ getServerSession: m.getServerSession }));
vi.mock('next/headers', () => ({ headers: async () => ({ get: m.header }) }));
vi.mock('@/lib/auth/options', () => ({ authOptions: {} }));
vi.mock('@/lib/db', () => ({ TX_MAX_WAIT_MS: 10_000, TX_TIMEOUT_MS: 15_000, prisma: { user: { findUnique: m.findUnique } } }));

import {
  bearerSessionResponse,
  getSession,
  issueSessionTokenForUser,
  resolveSession,
} from '@/lib/auth/session';
import { signSessionToken, verifySessionToken, SESSION_TOKEN_TTL_SECONDS } from '@/lib/auth/session-token';
import { sessionVersion } from '@/lib/auth/session-version';

const SECRET = 'test-secret-that-is-long-enough-to-be-realistic';
const HASH = '$2a$12$currentpasswordhash';
const NOW = Date.UTC(2026, 11, 18, 12, 0, 0);

const userRow = (over: Record<string, unknown> = {}) => ({
  id: 'user_1',
  email: 'user_1@pi.network',
  name: 'pioneer',
  role: 'user',
  tier: 'free',
  isActive: true,
  password: HASH,
  ...over,
});

const cookieSession = { user: { id: 'user_1', email: 'user_1@pi.network', name: 'pioneer' }, expires: 'soon' };

/** A valid header token for the default user. */
async function bearer(
  over: { sv?: string; userId?: string; sessionVersion?: number } = {},
  nowMs = NOW
) {
  const token = await signSessionToken(
    {
      userId: over.userId ?? 'user_1',
      role: 'user',
      tier: 'free',
      sv: over.sv ?? sessionVersion(HASH),
      ...(over.sessionVersion === undefined ? {} : { sessionVersion: over.sessionVersion }),
    },
    SECRET,
    nowMs
  );
  return token as string;
}

/** Pretend the request arrived with this Authorization header (and no cookie). */
function withAuthorization(value: string | null) {
  m.header.mockImplementation((name: string) => (name.toLowerCase() === 'authorization' ? value : null));
}

beforeEach(() => {
  // The tokens below are signed at NOW and the product code checks expiry against
  // the real clock, so the clock has to be pinned to NOW for these to stay valid.
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  vi.clearAllMocks();
  vi.stubEnv('NEXTAUTH_SECRET', SECRET);
  m.getServerSession.mockResolvedValue(null);
  m.findUnique.mockResolvedValue(userRow());
  withAuthorization(null);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe('cookie session (the path that works today)', () => {
  it('is used when the cookie is present, and needs no database check of its own', async () => {
    m.getServerSession.mockResolvedValue(cookieSession);
    const resolved = await resolveSession();
    expect(resolved?.transport).toBe('cookie');
    expect(resolved?.session.user.id).toBe('user_1');
    expect(m.findUnique).not.toHaveBeenCalled();
  });

  it('still wins when a header token is present too', async () => {
    m.getServerSession.mockResolvedValue(cookieSession);
    withAuthorization(`Bearer ${await bearer()}`);
    expect((await resolveSession())?.transport).toBe('cookie');
  });

  it('falls back to the header when the cookie session was revoked (getServerSession throws)', async () => {
    m.getServerSession.mockRejectedValue(new Error('SESSION_REVOKED'));
    withAuthorization(`Bearer ${await bearer()}`);
    expect((await resolveSession())?.transport).toBe('bearer');
  });

  it('still surfaces a database failure instead of reporting "signed out"', async () => {
    // The routes wrap getSession() in their own try/catch and answer 500: a
    // broken database must not be indistinguishable from a signed-out visitor.
    m.getServerSession.mockRejectedValue(new Error('Can\'t reach database server'));
    await expect(resolveSession()).rejects.toThrow('database');
  });

  it('is null for a signed-out visitor with neither transport', async () => {
    expect(await resolveSession()).toBeNull();
    expect(await getSession()).toBeNull();
  });
});

describe('header session (cookie absent: the defect)', () => {
  it('resolves the user from the Authorization header', async () => {
    withAuthorization(`Bearer ${await bearer()}`);
    const resolved = await resolveSession();

    expect(resolved?.transport).toBe('bearer');
    expect(resolved?.session.user).toMatchObject({ id: 'user_1', email: 'user_1@pi.network' });
    expect(resolved?.claims?.sub).toBe('user_1');
  });

  it('takes role and tier from the database, never from the token', async () => {
    m.findUnique.mockResolvedValue(userRow({ role: 'user', tier: 'pro' }));
    withAuthorization(`Bearer ${await bearer()}`);
    const resolved = await resolveSession();
    expect(resolved?.session.user.tier).toBe('pro');
    expect(resolved?.session.user.role).toBe('user');
  });

  it('accepts the header with a lower-case scheme', async () => {
    withAuthorization(`bearer ${await bearer()}`);
    expect(await getSession()).not.toBeNull();
  });

  it('rejects an expired token', async () => {
    // Signed 12h ago, so it is already past its expiry.
    const token = await bearer({}, Date.now() - SESSION_TOKEN_TTL_SECONDS * 1000 - 1000);
    withAuthorization(`Bearer ${token}`);
    expect(await resolveSession()).toBeNull();
  });

  it('rejects a token issued before a session-version bump (password change or reset)', async () => {
    withAuthorization(`Bearer ${await bearer({ sv: sessionVersion('$2a$12$oldpasswordhash') })}`);
    expect(await resolveSession()).toBeNull();
  });

  it('rejects a tampered token', async () => {
    const [prefix, header, , signature] = (await bearer()).split('.');
    const forgedPayload = Buffer.from(
      JSON.stringify({
        v: 1,
        sub: 'user_1',
        role: 'admin',
        tier: 'free',
        sv: sessionVersion(HASH),
        iat: Math.floor(NOW / 1000),
        exp: Math.floor(NOW / 1000) + SESSION_TOKEN_TTL_SECONDS,
      })
    ).toString('base64url');
    withAuthorization(`Bearer ${prefix}.${header}.${forgedPayload}.${signature}`);
    expect(await resolveSession()).toBeNull();
  });

  it('rejects a token for a deactivated account', async () => {
    m.findUnique.mockResolvedValue(userRow({ isActive: false }));
    withAuthorization(`Bearer ${await bearer()}`);
    expect(await resolveSession()).toBeNull();
  });

  it('rejects a token for an account that no longer exists', async () => {
    m.findUnique.mockResolvedValue(null);
    withAuthorization(`Bearer ${await bearer()}`);
    expect(await resolveSession()).toBeNull();
  });

  it('fails closed when the database cannot be read', async () => {
    m.findUnique.mockRejectedValue(new Error('db down'));
    withAuthorization(`Bearer ${await bearer()}`);
    expect(await resolveSession()).toBeNull();
  });

  it('rejects a token signed with another secret', async () => {
    const foreign = await signSessionToken(
      { userId: 'user_1', role: 'user', tier: 'free', sv: sessionVersion(HASH) },
      'some-other-deployment-secret',
      NOW
    );
    withAuthorization(`Bearer ${foreign}`);
    expect(await resolveSession()).toBeNull();
  });
});

describe('issuing a token after Pi verification', () => {
  it('signs a token that verifies and carries the current session version', async () => {
    const token = await issueSessionTokenForUser({ id: 'user_1', role: 'user', tier: 'free', password: HASH });
    expect(token).not.toBeNull();
    const claims = await verifySessionToken(token, SECRET, Date.now());
    expect(claims).toMatchObject({ sub: 'user_1', sv: sessionVersion(HASH) });
  });

  it('issues nothing when no secret is configured', async () => {
    vi.stubEnv('NEXTAUTH_SECRET', '');
    expect(await issueSessionTokenForUser({ id: 'user_1' })).toBeNull();
  });
});

describe('GET /api/auth/session for a bearer client', () => {
  it('answers with the session and says the header is carrying it', async () => {
    withAuthorization(`Bearer ${await bearer()}`);
    const response = await bearerSessionResponse((await bearer()) as string, NOW);
    expect(response?.status).toBe(200);
    const body = await response!.json();
    expect(body.via).toBe('bearer');
    expect(body.user).toMatchObject({ id: 'user_1', tier: 'free' });
    expect(body.expires).toBeTruthy();
    expect(response?.headers.get('Cache-Control')).toContain('no-store');
  });

  it('stays out of the way when the cookie already answers', async () => {
    m.getServerSession.mockResolvedValue(cookieSession);
    expect(await bearerSessionResponse(await bearer(), NOW)).toBeNull();
  });

  it('stays out of the way for an invalid token, so NextAuth answers', async () => {
    expect(await bearerSessionResponse('va1.a.b.c', NOW)).toBeNull();
  });

  it('renews a token past half its life, and only then', async () => {
    const token = await bearer();
    const fresh = await bearerSessionResponse(token, NOW);
    expect(fresh?.headers.get('X-Session-Token')).toBeNull();

    const late = NOW + SESSION_TOKEN_TTL_SECONDS * 1000 * 0.6;
    const renewed = await bearerSessionResponse(token, late);
    const renewedToken = renewed?.headers.get('X-Session-Token');
    expect(renewedToken).toBeTruthy();
    expect((await renewed!.json()).sessionToken).toBe(renewedToken);
    // The renewed token is itself a valid session for the same user.
    expect(await verifySessionToken(renewedToken, SECRET, late)).toMatchObject({ sub: 'user_1' });
  });
});

// "Sign out everywhere" (User.sessionVersion). The token carries the number it
// was minted with; the row carries the current one. A token with no number
// counts as 0, the column's default, so shipping this signs nobody out.
describe('sign out everywhere (bearer token)', () => {
  it('accepts a token minted before the claim existed while the account is at 0', async () => {
    m.findUnique.mockResolvedValue(userRow({ sessionVersion: 0 }));
    withAuthorization(`Bearer ${await bearer()}`);
    expect((await resolveSession())?.session.user.id).toBe('user_1');
  });

  it('refuses a token minted before the bump once the account has moved on', async () => {
    m.findUnique.mockResolvedValue(userRow({ sessionVersion: 1 }));
    withAuthorization(`Bearer ${await bearer()}`);
    expect(await resolveSession()).toBeNull();
  });

  it('refuses a token stamped with the old number', async () => {
    m.findUnique.mockResolvedValue(userRow({ sessionVersion: 1 }));
    withAuthorization(`Bearer ${await bearer({ sessionVersion: 0 })}`);
    expect(await resolveSession()).toBeNull();
  });

  it('accepts a token minted after the bump (a new sign-in)', async () => {
    m.findUnique.mockResolvedValue(userRow({ sessionVersion: 1 }));
    withAuthorization(`Bearer ${await bearer({ sessionVersion: 1 })}`);
    expect((await resolveSession())?.session.user.id).toBe('user_1');
  });

  it('keeps the number on a renewed token, so renewal does not sign anyone out', async () => {
    m.findUnique.mockResolvedValue(userRow({ sessionVersion: 2 }));
    const token = await bearer({ sessionVersion: 2 });
    const late = NOW + SESSION_TOKEN_TTL_SECONDS * 1000 * 0.6;

    const renewed = await bearerSessionResponse(token, late);
    const renewedToken = renewed?.headers.get('X-Session-Token');
    expect(renewedToken).toBeTruthy();
    expect(await verifySessionToken(renewedToken, SECRET, late)).toMatchObject({ sessionVersion: 2 });

    // And the renewed token is still a live session on the next request. The
    // clock moves to the moment it was minted: a token issued in the future is
    // refused as a clock-skew attempt, which is the rule being reused here.
    vi.setSystemTime(late);
    withAuthorization(`Bearer ${renewedToken}`);
    expect((await resolveSession())?.session.user.id).toBe('user_1');
  });

  it('does not treat a database failure as a version mismatch', async () => {
    // A failed read is not "version 0": nothing is compared and nothing is
    // written, so the same token works again as soon as the row is readable.
    m.findUnique.mockRejectedValueOnce(new Error('db down'));
    withAuthorization(`Bearer ${await bearer({ sessionVersion: 3 })}`);
    expect(await resolveSession()).toBeNull();

    m.findUnique.mockResolvedValue(userRow({ sessionVersion: 3 }));
    expect((await resolveSession())?.session.user.id).toBe('user_1');
  });

  it('is stamped into a token issued at sign-in', async () => {
    const token = await issueSessionTokenForUser({
      id: 'user_1',
      role: 'user',
      tier: 'free',
      password: HASH,
      sessionVersion: 4,
    });
    expect(await verifySessionToken(token, SECRET, Date.now())).toMatchObject({ sessionVersion: 4 });
  });
});
