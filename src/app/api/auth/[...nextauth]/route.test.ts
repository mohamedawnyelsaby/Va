// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const m = vi.hoisted(() => ({ handler: vi.fn(), bearerSessionResponse: vi.fn() }));

vi.mock('next-auth', () => ({ default: () => m.handler }));
vi.mock('@/lib/auth/options', () => ({ authOptions: {} }));
// The resolution itself is covered by src/lib/auth/session.test.ts; here we
// only check which requests the route hands to it.
vi.mock('@/lib/auth/session', () => ({ bearerSessionResponse: m.bearerSessionResponse }));

import { GET, POST } from '@/app/api/auth/[...nextauth]/route';

const ctx = { params: Promise.resolve({ nextauth: ['callback', 'pi-network'] }) };

beforeEach(() => {
  vi.clearAllMocks();
  m.handler.mockResolvedValue(new Response('ok'));
  m.bearerSessionResponse.mockResolvedValue(null);
});

describe('NextAuth route', () => {
  it('POST passes straight through to NextAuth (Pi sign-in, signout, csrf)', async () => {
    for (const path of ['signout', 'callback/pi-network', 'session']) {
      await POST(new NextRequest(`http://localhost/api/auth/${path}`, { method: 'POST' }), ctx);
    }
    expect(m.handler).toHaveBeenCalledTimes(3);
  });

  it('leaves the request body intact for NextAuth', async () => {
    m.handler.mockImplementation(async (req: Request) => new Response(await req.text()));
    const req = new NextRequest('http://localhost/api/auth/callback/pi-network', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: 'uid=p1',
    });
    const res = await POST(req, ctx);
    expect(await res.text()).toContain('uid=p1');
  });

  it('GET passes straight through', async () => {
    await GET(new NextRequest('http://localhost/api/auth/session'), ctx);
    expect(m.handler).toHaveBeenCalledTimes(1);
  });
});

describe('GET /api/auth/session with an Authorization bearer token', () => {
  const sessionCtx = { params: Promise.resolve({ nextauth: ['session'] }) };

  it('answers from the token instead of NextAuth, for useSession() in a cookie-blocked browser', async () => {
    m.bearerSessionResponse.mockResolvedValue(
      Response.json({ user: { id: 'u1' }, via: 'bearer' })
    );

    const res = await GET(
      new NextRequest('http://localhost/api/auth/session', {
        headers: { authorization: 'Bearer va1.a.b.c' },
      }),
      sessionCtx
    );

    expect(m.bearerSessionResponse).toHaveBeenCalledWith('va1.a.b.c');
    expect(m.handler).not.toHaveBeenCalled();
    expect((await res.json()).via).toBe('bearer');
  });

  it('passes through when the cookie answers, or the token is not valid', async () => {
    const res = await GET(
      new NextRequest('http://localhost/api/auth/session', {
        headers: { authorization: 'Bearer va1.a.b.c' },
      }),
      sessionCtx
    );

    expect(m.handler).toHaveBeenCalledTimes(1);
    expect(await res.text()).toBe('ok');
  });

  it('does not consult the token for any other auth path', async () => {
    await GET(
      new NextRequest('http://localhost/api/auth/csrf', {
        headers: { authorization: 'Bearer va1.a.b.c' },
      }),
      { params: Promise.resolve({ nextauth: ['csrf'] }) }
    );

    expect(m.bearerSessionResponse).not.toHaveBeenCalled();
    expect(m.handler).toHaveBeenCalledTimes(1);
  });

  it('never asks the resolver when no bearer token is present', async () => {
    await GET(new NextRequest('http://localhost/api/auth/session'), sessionCtx);
    expect(m.bearerSessionResponse).not.toHaveBeenCalled();
    expect(m.handler).toHaveBeenCalledTimes(1);
  });
});
