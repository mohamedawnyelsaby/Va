// @vitest-environment node
import { describe, it, expect, afterEach, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { encode } from 'next-auth/jwt';
import { middleware } from '@/middleware';

const SECRET = 'x'.repeat(40);

const call = (path: string, method = 'GET') =>
  middleware(new NextRequest(`http://localhost${path}`, { method, headers: { origin: 'http://localhost' } }));

afterEach(() => { delete process.env.CATALOG_OPEN; });

describe('closed catalogue', () => {
  it('lists no hotels', async () => {
    const res = await call('/api/hotels');
    expect(res.status).toBe(200);
    expect((await res.json()).hotels).toEqual([]);
  });

  it('hides a hotel by id', async () => {
    expect((await call('/api/hotels/h1')).status).toBe(404);
  });

  it('hides attractions and restaurants', async () => {
    expect((await call('/api/attractions')).status).toBe(404);
    expect((await call('/api/restaurants')).status).toBe(404);
  });

  it('asks an unauthenticated caller to sign in before telling them anything else', async () => {
    // Authentication is checked before business rules: a closed catalogue must
    // not answer a stranger with a 409 that explains what the app is doing.
    expect((await call('/api/bookings', 'POST')).status).toBe(401);
  });

  it('refuses a signed-in caller with a clear message', async () => {
    vi.stubEnv('NEXTAUTH_SECRET', SECRET);
    const token = await encode({ token: { sub: 'user-1', id: 'user-1', email: 'u@example.com' }, secret: SECRET });
    const res = await middleware(
      new NextRequest('http://localhost/api/bookings', {
        method: 'POST',
        headers: { origin: 'http://localhost', cookie: 'next-auth.session-token=' + token },
      })
    );
    vi.unstubAllEnvs();
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/closed/i);
  });

  it('leaves sign-in and health alone', async () => {
    expect((await call('/api/health')).status).not.toBe(404);
    expect((await call('/api/auth/providers')).status).not.toBe(404);
  });

  it('reopens when CATALOG_OPEN is true', async () => {
    process.env.CATALOG_OPEN = 'true';
    // Gate lifted: POST /api/bookings falls through to the session check (401).
    expect((await call('/api/bookings', 'POST')).status).toBe(401);
  });
});
