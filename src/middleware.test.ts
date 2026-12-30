// @vitest-environment node
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { encode } from 'next-auth/jwt';
import { NextRequest } from 'next/server';
import { middleware } from '@/middleware';
import { signSessionToken } from '@/lib/auth/session-token';
import { FRAME_ANCESTORS, buildCspReportOnly } from '@/lib/security/csp';

const visit = (path: string, headers: Record<string, string> = {}) =>
  middleware(new NextRequest(`http://localhost${path}`, { headers }));
const target = (res: Response) => new URL(res.headers.get('location') ?? '', 'http://localhost').pathname;

afterEach(() => { delete process.env.CATALOG_OPEN; });

describe('middleware security headers', () => {
  it('keeps frame-ancestors enforced and sends the full policy as Report-Only', async () => {
    const res = await visit('/en/hotels');
    expect(res.headers.get('Content-Security-Policy')).toContain("frame-ancestors 'self'");
    const reportOnly = res.headers.get('Content-Security-Policy-Report-Only') ?? '';
    expect(reportOnly).toContain("default-src 'self'");
    expect(reportOnly).toContain('https://sdk.minepi.com');
    expect(reportOnly).toContain('report-uri /api/csp-report');
    // Report-Only: the enforced header must not have gained a full policy.
    expect(res.headers.get('Content-Security-Policy')).not.toContain('default-src');
  });
});

// The Pi Testnet deployment is where the policy is enforced first: a violation
// there is blocked and still reported. Every other host -- Mainnet above all --
// keeps exactly what it runs today: the full policy as Report-Only.
describe('middleware CSP enforcement by host', () => {
  const at = (host: string, path = '/en/hotels') =>
    middleware(new NextRequest(`https://${host}${path}`, { headers: { host } }));

  it('enforces the full policy on the Testnet host and still reports', async () => {
    const res = await at('va-pied.vercel.app');
    const enforced = res.headers.get('Content-Security-Policy') ?? '';
    expect(enforced).toContain("default-src 'self'");
    expect(enforced).toContain("frame-ancestors 'self' https://*.pinet.com");
    // Violations from the testnet still reach the route we own.
    expect(enforced).toContain('report-uri /api/csp-report');
    // The enforced policy is the same policy, not a second copy that can drift.
    // The nonce is per request by design, so the comparison cannot be against a
    // policy that has none: it is the same builder, fed the nonce this response
    // says it used. Byte-equality against a nonce-free policy could only ever
    // pin one request's value and would fail the moment the nonce changed.
    const nonce = res.headers.get('x-nonce');
    expect(nonce, 'the response must carry the nonce it put in the policy').toBeTruthy();
    expect(enforced).toContain(`'nonce-${nonce}'`);
    expect(enforced).toBe(buildCspReportOnly(nonce ?? undefined));
    // One header, not the same policy twice under two names.
    expect(res.headers.get('Content-Security-Policy-Report-Only')).toBeNull();
  });

  it('keeps Mainnet on Report-Only with the unchanged frame-ancestors header', async () => {
    const res = await at('va-mainnet.vercel.app');
    expect(res.headers.get('Content-Security-Policy')).toBe(FRAME_ANCESTORS);
    const reportOnly = res.headers.get('Content-Security-Policy-Report-Only') ?? '';
    expect(reportOnly).toContain("default-src 'self'");
    expect(reportOnly).toContain('report-uri /api/csp-report');
    // Report-Only: the enforced header is still frame-ancestors and nothing else.
    expect(res.headers.get('Content-Security-Policy')).not.toContain('default-src');
  });

  it('keeps an unknown host on Report-Only', async () => {
    const res = await at('va-git-someone.vercel.app');
    expect(res.headers.get('Content-Security-Policy')).toBe(FRAME_ANCESTORS);
    expect(res.headers.get('Content-Security-Policy-Report-Only')).toContain("default-src 'self'");
  });
});

describe('middleware locale detection', () => {
  it.each([
    // Only English and Arabic are translated, so a French or Japanese browser
    // lands on the English page rather than an English page under /fr or /ja.
    ['fr-FR,fr;q=0.9', '/en/hotels'],
    ['ar-EG,ar;q=0.9', '/ar/hotels'],
    ['ja,en;q=0.5', '/en/hotels'],
  ])('redirects "%s" to a supported locale', async (lang, expected) => {
    expect(target(await visit('/hotels', { 'accept-language': lang }))).toBe(expected);
  });

  it.each(['it-IT,it;q=0.9', 'ko-KR,ko;q=0.9'])(
    'sends unsupported "%s" to English instead of a 404-ing /it or /ko',
    async (lang) => {
      expect(target(await visit('/hotels', { 'accept-language': lang }))).toBe('/en/hotels');
    }
  );

  it('ignores an NEXT_LOCALE cookie that names an unsupported locale', async () => {
    expect(target(await visit('/hotels', { cookie: 'NEXT_LOCALE=ko' }))).toBe('/en/hotels');
  });

  it('honours a valid NEXT_LOCALE cookie', async () => {
    expect(target(await visit('/hotels', { cookie: 'NEXT_LOCALE=ar' }))).toBe('/ar/hotels');
  });

  it('sends a retired locale prefix to the English page, not an English page under /fr', async () => {
    const res = await visit('/fr/hotels');
    expect(res.status).toBe(308);
    expect(target(res)).toBe('/en/hotels');
  });

  it('does not redirect a path that already has a supported locale', async () => {
    const res = await visit('/ar/hotels');
    expect(res.headers.get('location')).toBeNull();
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
  });
});

describe('middleware deployment-only tools', () => {
  it.each(['/en/dev/a2u-test', '/ar/dev/a2u-test/'])('hides the A2U test page on Mainnet: %s', async (path) => {
    const res = await middleware(new NextRequest(`https://va-mainnet.vercel.app${path}`, {
      headers: { host: 'va-mainnet.vercel.app' },
    }));
    expect(res.status).toBe(404);
  });

  // FE-22 deleted /[locale]/dev/a2u-test, and tests/dev-page-absent.test.ts keeps
  // it out of the build, so no host serves the page any more: the 404 here comes
  // from the unknown-path gate, not from the mainnet rule above. The mainnet rule
  // stays as the second layer for anything that adds a /dev/ route later. There
  // is no host left where a 200 could be asserted, which is why this case asserts
  // the page's absence rather than a difference between hosts.
  it('the A2U test page is gone on the Testnet host too', async () => {
    const res = await middleware(new NextRequest('https://va-pied.vercel.app/en/dev/a2u-test', {
      headers: { host: 'va-pied.vercel.app' },
    }));
    expect(res.status).toBe(404);
  });
});


describe('middleware API protection', () => {
  // These exercise the open catalogue; the closed state has its own tests.
  beforeEach(() => { process.env.CATALOG_OPEN = 'true'; });

  const api = (path: string, init: { method?: string; headers?: Record<string, string> } = {}) =>
    middleware(new NextRequest(`http://localhost${path}`, init));

  it('rejects an unknown Origin with 403', async () => {
    const res = await api('/api/hotels', { headers: { origin: 'https://evil.example' } });
    expect(res.status).toBe(403);
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('rejects a preflight from an unknown Origin', async () => {
    const res = await api('/api/bookings', { method: 'OPTIONS', headers: { origin: 'https://evil.example' } });
    expect(res.status).toBe(403);
  });

  it('answers a preflight from the app itself and echoes only that origin', async () => {
    const res = await api('/api/hotels', { method: 'OPTIONS', headers: { origin: 'http://localhost' } });
    expect(res.status).toBe(204);
    expect(res.headers.get('access-control-allow-origin')).toBe('http://localhost');
  });

  it.each(['/api/bookings', '/api/payments/pi/create', '/api/user', '/api/favorites'])(
    'returns 401 for %s without a session',
    async (path) => {
      const res = await api(path, { method: 'POST' });
      expect(res.status).toBe(401);
    }
  );

  it('does not let a dotted path skip the API checks', async () => {
    const res = await api('/api/bookings/a.b', { method: 'POST' });
    expect(res.status).toBe(401);
  });

  it('keeps public reads and the signed webhook reachable without a session', async () => {
    expect((await api('/api/hotels')).status).toBe(200);
    expect((await api('/api/health')).status).toBe(200);
    expect((await api('/api/webhooks/pi', { method: 'POST' })).status).toBe(200);
  });

  it('redirects a sensitive page to sign-in when there is no session', async () => {
    const res = await visit('/en/wallet');
    expect(res.status).toBe(307);
    expect(target(res)).toBe('/en/auth/signin');
    expect(res.headers.get('location')).toContain('callbackUrl=%2Fen%2Fwallet');
  });
});


describe('middleware with a real NextAuth session cookie', () => {
  const SECRET = 'x'.repeat(40);
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  const call = async (path: string, cookieName: string, method = 'GET') => {
    const token = await encode({ token: { sub: 'user-1', id: 'user-1', email: 'u@example.com' }, secret: SECRET });
    return middleware(
      new NextRequest(`http://localhost${path}`, { method, headers: { cookie: `${cookieName}=${token}` } })
    );
  };

  it('accepts a valid session cookie (development cookie name)', async () => {
    vi.stubEnv('NEXTAUTH_SECRET', SECRET);
    expect((await call('/api/bookings', 'next-auth.session-token')).status).toBe(200);
    expect((await call('/en/wallet', 'next-auth.session-token')).status).toBe(200);
  });

  it('accepts a valid session cookie in production (__Secure- name)', async () => {
    vi.stubEnv('NEXTAUTH_SECRET', SECRET);
    vi.stubEnv('NODE_ENV', 'production');
    expect((await call('/api/bookings', '__Secure-next-auth.session-token')).status).toBe(200);
    expect((await call('/en/wallet', '__Secure-next-auth.session-token')).status).toBe(200);
  });

  it('rejects a cookie signed with a different secret', async () => {
    vi.stubEnv('NEXTAUTH_SECRET', 'y'.repeat(40));
    expect((await call('/api/bookings', 'next-auth.session-token')).status).toBe(401);
  });
});

// A browser that refuses the third-party session cookie carries the same
// session in an Authorization header. The gate has to accept it for the API
// and for protected pages, and reject anything invalid exactly like a cookie.
describe('middleware with a bearer session token (no cookie)', () => {
  const SECRET = 'z'.repeat(40);
  const sv = 'abc123def456abcd';

  beforeEach(() => {
    process.env.CATALOG_OPEN = 'true';
    vi.stubEnv('NEXTAUTH_SECRET', SECRET);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    delete process.env.CATALOG_OPEN;
  });

  const token = (nowMs?: number) =>
    signSessionToken({ userId: 'user-1', role: 'user', tier: 'free', sv }, SECRET, nowMs) as Promise<string>;

  const call = async (path: string, authorization: string, method = 'GET') =>
    middleware(new NextRequest(`http://localhost${path}`, { method, headers: { authorization } }));

  it('accepts a valid token for a protected API route', async () => {
    expect((await call('/api/bookings', `Bearer ${await token()}`, 'POST')).status).toBe(200);
    expect((await call('/api/user', `Bearer ${await token()}`)).status).toBe(200);
  });

  it('accepts a valid token for a protected page instead of redirecting to sign-in', async () => {
    const res = await call('/en/wallet', `Bearer ${await token()}`);
    expect(res.status).toBe(200);
    expect(res.headers.get('location')).toBeNull();
  });

  it('still refuses a request without any session', async () => {
    expect((await call('/api/bookings', '', 'POST')).status).toBe(401);
  });

  it('rejects an expired token', async () => {
    const stale = await token(Date.now() - 24 * 60 * 60 * 1000);
    expect((await call('/api/bookings', `Bearer ${stale}`, 'POST')).status).toBe(401);
    expect(target(await call('/en/wallet', `Bearer ${stale}`))).toBe('/en/auth/signin');
  });

  it('rejects a token signed with a different secret', async () => {
    const foreign = await signSessionToken({ userId: 'user-1', role: 'user', tier: 'free', sv }, 'q'.repeat(40));
    expect((await call('/api/bookings', `Bearer ${foreign}`, 'POST')).status).toBe(401);
  });

  it('rejects a tampered token', async () => {
    const [prefix, header, , signature] = (await token()).split('.');
    const forged = Buffer.from(
      JSON.stringify({ v: 1, sub: 'user-1', role: 'admin', tier: 'free', sv, iat: 1, exp: 9999999999 })
    ).toString('base64url');
    expect((await call('/api/bookings', `Bearer ${prefix}.${header}.${forged}.${signature}`, 'POST')).status).toBe(401);
  });

  it('keeps the Origin allowlist: a valid token does not excuse a foreign Origin', async () => {
    const res = await middleware(
      new NextRequest('http://localhost/api/bookings', {
        method: 'POST',
        headers: { authorization: `Bearer ${await token()}`, origin: 'https://evil.example' },
      })
    );
    expect(res.status).toBe(403);
  });
});
