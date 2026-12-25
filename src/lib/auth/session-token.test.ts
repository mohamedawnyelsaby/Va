// @vitest-environment node
//
// The token is the whole point of the fix: it is the session for browsers that
// refuse the third-party cookie. These tests pin the properties that make it
// safe to accept: it is signed, it expires, and anything altered is rejected.
import { describe, it, expect } from 'vitest';
import {
  SESSION_TOKEN_PREFIX,
  SESSION_TOKEN_TTL_SECONDS,
  readBearerToken,
  shouldRenewSessionToken,
  signSessionToken,
  verifySessionToken,
} from '@/lib/auth/session-token';

const SECRET = 'test-secret-that-is-long-enough-to-be-realistic';
const NOW = Date.UTC(2026, 11, 18, 12, 0, 0);

const input = { userId: 'user_1', role: 'user', tier: 'free', sv: 'abc123def456abcd' };

const decodePart = (part: string) => JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));

async function signed(over: Partial<typeof input> = {}, secret = SECRET, nowMs = NOW) {
  const token = await signSessionToken({ ...input, ...over }, secret, nowMs);
  expect(token, 'token was not signed').not.toBeNull();
  return token as string;
}

describe('session token — issuing', () => {
  it('carries the user id, role, tier and session version, and expires', async () => {
    const token = await signed();
    const claims = await verifySessionToken(token, SECRET, NOW);

    expect(claims).toMatchObject({
      sub: 'user_1',
      role: 'user',
      tier: 'free',
      sv: 'abc123def456abcd',
    });
    expect(claims!.iat).toBe(Math.floor(NOW / 1000));
    expect(claims!.exp).toBe(Math.floor(NOW / 1000) + SESSION_TOKEN_TTL_SECONDS);
  });

  it('says what it is, so it can never be mistaken for another token', async () => {
    const token = await signed();
    expect(token.startsWith(`${SESSION_TOKEN_PREFIX}.`)).toBe(true);
    expect(token.split('.')).toHaveLength(4);
  });

  it('puts nothing in the payload beyond what the cookie session already carries', async () => {
    const payload = decodePart((await signed()).split('.')[2]);
    // sessionVersion mirrors the same field the cookie's JWT carries, and it is
    // a number, not an identity: no email, no Pi token, no wallet address.
    expect(Object.keys(payload).sort()).toEqual([
      'exp',
      'iat',
      'role',
      'sessionVersion',
      'sub',
      'sv',
      'tier',
      'v',
    ]);
  });

  it('does not issue a token without a secret', async () => {
    expect(await signSessionToken(input, '', NOW)).toBeNull();
  });

  it('does not issue a token without a user id or a session version', async () => {
    expect(await signSessionToken({ ...input, userId: '  ' }, SECRET, NOW)).toBeNull();
    expect(await signSessionToken({ ...input, sv: '' }, SECRET, NOW)).toBeNull();
  });
});

describe('session token — verification rejects what it should', () => {
  it('accepts a fresh token', async () => {
    expect(await verifySessionToken(await signed(), SECRET, NOW)).not.toBeNull();
  });

  it('rejects an expired token', async () => {
    const token = await signed();
    const afterExpiry = NOW + SESSION_TOKEN_TTL_SECONDS * 1000 + 1000;
    expect(await verifySessionToken(token, SECRET, afterExpiry)).toBeNull();
  });

  it('rejects a token whose payload was edited (role escalated to admin)', async () => {
    const [prefix, header, , signature] = (await signed()).split('.');
    const forged = Buffer.from(
      JSON.stringify({
        v: 1,
        sub: 'user_1',
        role: 'admin',
        tier: 'free',
        sv: 'abc123def456abcd',
        iat: Math.floor(NOW / 1000),
        exp: Math.floor(NOW / 1000) + SESSION_TOKEN_TTL_SECONDS,
      })
    ).toString('base64url');

    expect(await verifySessionToken(`${prefix}.${header}.${forged}.${signature}`, SECRET, NOW)).toBeNull();
  });

  it('rejects a token whose signature was replaced', async () => {
    const [prefix, header, payload] = (await signed()).split('.');
    const other = (await signed({ userId: 'user_2' })).split('.')[3];
    expect(await verifySessionToken(`${prefix}.${header}.${payload}.${other}`, SECRET, NOW)).toBeNull();
  });

  it('rejects a token signed with a different secret', async () => {
    const foreign = await signed({}, 'a-completely-different-secret-value');
    expect(await verifySessionToken(foreign, SECRET, NOW)).toBeNull();
  });

  it('rejects a token that claims alg "none"', async () => {
    const [prefix, , payload, signature] = (await signed()).split('.');
    const noneHeader = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    expect(await verifySessionToken(`${prefix}.${noneHeader}.${payload}.${signature}`, SECRET, NOW)).toBeNull();
  });

  it('rejects malformed input instead of throwing', async () => {
    for (const bad of ['', 'abc', 'va1.a.b', 'va1.a.b.c', 'va2.a.b.c', 'va1.!!.??.**', 'va1.a.b.c.d']) {
      expect(await verifySessionToken(bad, SECRET, NOW)).toBeNull();
    }
  });

  it('rejects everything when no secret is configured (fail closed)', async () => {
    expect(await verifySessionToken(await signed(), '', NOW)).toBeNull();
  });

  it('rejects a token from the far future (clock-skew guard)', async () => {
    const token = await signed({}, SECRET, NOW + 60 * 60 * 1000);
    expect(await verifySessionToken(token, SECRET, NOW)).toBeNull();
  });
});

describe('session token — renewal and header parsing', () => {
  it('renews only once the token is past half its life', async () => {
    const claims = (await verifySessionToken(await signed(), SECRET, NOW))!;
    expect(shouldRenewSessionToken(claims, NOW)).toBe(false);
    expect(shouldRenewSessionToken(claims, NOW + SESSION_TOKEN_TTL_SECONDS * 1000 * 0.6)).toBe(true);
  });

  it.each([
    ['Bearer abc.def.ghi.jkl', 'abc.def.ghi.jkl'],
    ['bearer abc.def.ghi.jkl', 'abc.def.ghi.jkl'],
    ['  Bearer   abc.def.ghi.jkl  ', 'abc.def.ghi.jkl'],
    ['Basic abc', null],
    ['Bearer', null],
    ['Bearer a b', null],
    ['', null],
    [null, null],
  ])('reads %s as %s', (header, expected) => {
    expect(readBearerToken(header)).toBe(expected);
  });
});
