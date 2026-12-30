// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';

const m = vi.hoisted(() => ({ findUnique: vi.fn() }));

vi.mock('@/lib/db', () => ({ TX_MAX_WAIT_MS: 10_000, TX_TIMEOUT_MS: 15_000, prisma: { user: { findUnique: m.findUnique } } }));
vi.mock('@/lib/monitoring/sentry', () => ({ captureException: vi.fn() }));

import { authOptions } from '@/lib/auth/options';
import { sessionVersion } from '@/lib/auth/session-version';

type JwtCb = NonNullable<NonNullable<typeof authOptions.callbacks>['jwt']>;
const jwt = (args: Record<string, unknown>) => (authOptions.callbacks!.jwt as JwtCb)(args as never);

const HASH = '$2a$12$currentpasswordhash';
const activeUser = (over: Record<string, unknown> = {}) => ({ isActive: true, password: HASH, ...over });

beforeEach(() => vi.clearAllMocks());

describe('jwt callback — session revocation (token reads after sign-in)', () => {
  it('keeps a valid session untouched', async () => {
    m.findUnique.mockResolvedValue(activeUser());
    const token = { id: 'u1', sv: sessionVersion(HASH) };
    await expect(jwt({ token })).resolves.toMatchObject({ id: 'u1' });
  });

  it('revokes when the password changed after the token was issued', async () => {
    m.findUnique.mockResolvedValue(activeUser({ password: '$2a$12$NEWpasswordhash' }));
    await expect(jwt({ token: { id: 'u1', sv: sessionVersion(HASH) } })).rejects.toThrow(
      'SESSION_REVOKED'
    );
  });

  it('revokes when a password was REMOVED ', async () => {
    m.findUnique.mockResolvedValue(activeUser({ password: null }));
    await expect(jwt({ token: { id: 'u1', sv: sessionVersion(HASH) } })).rejects.toThrow(
      'SESSION_REVOKED'
    );
  });

  it('revokes a deactivated account', async () => {
    m.findUnique.mockResolvedValue(activeUser({ isActive: false }));
    await expect(jwt({ token: { id: 'u1', sv: sessionVersion(HASH) } })).rejects.toThrow(
      'SESSION_REVOKED'
    );
  });

  it('revokes when the user no longer exists', async () => {
    m.findUnique.mockResolvedValue(null);
    await expect(jwt({ token: { id: 'ghost', sv: 'x' } })).rejects.toThrow('SESSION_REVOKED');
  });

  it('adopts the current state for tokens issued BEFORE this check existed (no mass logout)', async () => {
    m.findUnique.mockResolvedValue(activeUser());
    const out = await jwt({ token: { id: 'u1' } });
    expect(out.sv).toBe(sessionVersion(HASH));
  });

  it('a legacy token is still revoked if the account is inactive', async () => {
    m.findUnique.mockResolvedValue(activeUser({ isActive: false }));
    await expect(jwt({ token: { id: 'u1' } })).rejects.toThrow('SESSION_REVOKED');
  });

  it('passwordless accounts (Pi) stay valid and are not revoked spuriously', async () => {
    m.findUnique.mockResolvedValue(activeUser({ password: null }));
    const token = { id: 'pi1', sv: sessionVersion(null) };
    await expect(jwt({ token })).resolves.toMatchObject({ id: 'pi1' });
  });
});

describe('jwt callback — sign-in', () => {
  it('stamps role, tier and the credentials fingerprint into the new token', async () => {
    m.findUnique.mockResolvedValue({ role: 'admin', tier: 'pro', password: HASH });
    const out = await jwt({
      token: { sub: 'u1' },
      user: { id: 'u1' },
      account: { provider: 'credentials' },
    });
    expect(out).toMatchObject({ id: 'u1', role: 'admin', tier: 'pro', sv: sessionVersion(HASH) });
  });

  it('a token issued at sign-in is accepted by the very next revalidation', async () => {
    m.findUnique.mockResolvedValue({ role: 'user', tier: 'free', password: HASH });
    const issued = await jwt({ token: {}, user: { id: 'u1' }, account: { provider: 'credentials' } });

    m.findUnique.mockResolvedValue(activeUser());
    await expect(jwt({ token: issued })).resolves.toMatchObject({ id: 'u1' });
  });
});

// "Sign out everywhere" on the cookie transport. Same rule as the bearer
// token: the number is stamped at sign-in, a token with no number counts as 0,
// and a row that cannot be read is an error, not a revocation.
describe('jwt callback — sign out everywhere (sessionVersion)', () => {
  it('keeps a token minted before the claim existed while the account is at 0', async () => {
    m.findUnique.mockResolvedValue(activeUser({ sessionVersion: 0 }));
    await expect(jwt({ token: { id: 'u1', sv: sessionVersion(HASH) } })).resolves.toMatchObject({
      id: 'u1',
    });
  });

  it('revokes every cookie session after the bump', async () => {
    m.findUnique.mockResolvedValue(activeUser({ sessionVersion: 1 }));
    await expect(jwt({ token: { id: 'u1', sv: sessionVersion(HASH) } })).rejects.toThrow(
      'SESSION_REVOKED'
    );
    await expect(
      jwt({ token: { id: 'u1', sv: sessionVersion(HASH), sessionVersion: 0 } })
    ).rejects.toThrow('SESSION_REVOKED');
  });

  it('accepts the session created after the bump', async () => {
    m.findUnique.mockResolvedValue(activeUser({ sessionVersion: 1 }));
    await expect(
      jwt({ token: { id: 'u1', sv: sessionVersion(HASH), sessionVersion: 1 } })
    ).resolves.toMatchObject({ id: 'u1' });
  });

  it('stamps the current version into a new sign-in', async () => {
    m.findUnique.mockResolvedValue({ role: 'user', tier: 'free', password: HASH, sessionVersion: 3 });
    const out = await jwt({
      token: { sub: 'u1' },
      user: { id: 'u1' },
      account: { provider: 'credentials' },
    });
    expect(out).toMatchObject({ id: 'u1', sessionVersion: 3 });
  });

  it('surfaces a failed row read instead of revoking the session', async () => {
    m.findUnique.mockRejectedValue(new Error('db down'));
    const error = await Promise.resolve(jwt({ token: { id: 'u1', sv: sessionVersion(HASH) } })).catch(
      (e: Error) => e
    );
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).not.toBe('SESSION_REVOKED');
  });
});
