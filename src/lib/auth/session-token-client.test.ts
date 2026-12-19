// @vitest-environment jsdom
//
// Browser side of the header session: holding the token, and putting it on our
// own API calls without editing every fetch() in the app.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

type TokenModule = typeof import('@/lib/auth/session-token-client');

let mod: TokenModule;
let fetchMock: ReturnType<typeof vi.fn>;

/** Fresh module state, with a spy standing in for the browser's fetch. */
async function loadModule() {
  vi.resetModules();
  fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }));
  window.fetch = fetchMock as unknown as typeof fetch;
  mod = await import('@/lib/auth/session-token-client');
}

const headersOf = (call: number) => new Headers(fetchMock.mock.calls[call][1]?.headers);

beforeEach(async () => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  await loadModule();
});

afterEach(() => {
  window.localStorage.clear();
});

describe('carrying the session token', () => {
  it('adds the Authorization header to a same-origin API request', async () => {
    mod.setSessionToken('token-1');
    await window.fetch('/api/user');

    expect(headersOf(0).get('authorization')).toBe('Bearer token-1');
  });

  it('adds it to an absolute same-origin URL too', async () => {
    mod.setSessionToken('token-1');
    await window.fetch(`${window.location.origin}/api/bookings?page=2`);

    expect(headersOf(0).get('authorization')).toBe('Bearer token-1');
  });

  it('sends nothing when no token is held (the cookie path stays untouched)', async () => {
    await window.fetch('/api/user');
    expect(headersOf(0).get('authorization')).toBeNull();
  });

  it('carries it on a page navigation fetch too (Next RSC requests need the session)', async () => {
    mod.setSessionToken('token-1');
    await window.fetch('/en/dashboard?_rsc=1', { headers: { RSC: '1' } });

    expect(headersOf(0).get('authorization')).toBe('Bearer token-1');
  });

  it('never sends it to another origin, or to build assets', async () => {
    mod.setSessionToken('token-1');
    await window.fetch('https://pinet.com/somewhere');
    await window.fetch('/_next/static/chunks/main.js');
    await window.fetch('/screenshots/home.png');

    expect(headersOf(0).get('authorization')).toBeNull();
    expect(headersOf(1).get('authorization')).toBeNull();
    expect(headersOf(2).get('authorization')).toBeNull();
  });

  it("does not overwrite a caller's own Authorization header", async () => {
    mod.setSessionToken('token-1');
    await window.fetch('/api/user', { headers: { authorization: 'Bearer something-else' } });

    expect(headersOf(0).get('authorization')).toBe('Bearer something-else');
  });

  it('works when the caller passes a Request object', async () => {
    mod.setSessionToken('token-1');
    const request = new Request(`${window.location.origin}/api/user`, { method: 'POST' });
    await window.fetch(request);

    // The caller's Request goes to fetch as it is; the header rides on the init.
    expect(fetchMock.mock.calls[0][0]).toBe(request);
    expect(headersOf(0).get('authorization')).toBe('Bearer token-1');
    expect(request.method).toBe('POST');
  });

  it('carries init.signal through when the input is a Request object', async () => {
    // The defect: the Request branch rebuilt the request with headers only, so
    // an abort from the caller never reached the real fetch.
    mod.setSessionToken('token-1');
    const controller = new AbortController();
    const request = new Request(`${window.location.origin}/api/user`);

    await window.fetch(request, { signal: controller.signal });
    controller.abort();

    // The caller's signal travels in the init, so the abort reaches the real fetch.
    expect(fetchMock.mock.calls[0][0]).toBe(request);
    expect(headersOf(0).get('authorization')).toBe('Bearer token-1');
    expect(fetchMock.mock.calls[0][1]?.signal).toBe(controller.signal);
    expect((fetchMock.mock.calls[0][1]?.signal as AbortSignal).aborted).toBe(true);
  });
});

describe('keeping the token', () => {
  it('holds it in memory only until told to persist', () => {
    mod.setSessionToken('token-1');
    expect(window.localStorage.getItem('va.session-token')).toBeNull();

    expect(mod.persistSessionToken()).toBe(true);
    expect(window.localStorage.getItem('va.session-token')).toBe('token-1');
  });

  it('loads a token left by an earlier visit', async () => {
    window.localStorage.setItem('va.session-token', 'stored-token');
    await loadModule();

    expect(mod.getSessionToken()).toBe('stored-token');
  });

  it('clears memory and storage on sign-out', () => {
    mod.setSessionToken('token-1', { persist: true });
    mod.clearSessionToken();

    expect(mod.getSessionToken()).toBeNull();
    expect(window.localStorage.getItem('va.session-token')).toBeNull();
  });

  it('can drop this tab\'s copy without deleting the stored token other tabs share', () => {
    mod.setSessionToken('token-1', { persist: true });
    mod.forgetSessionToken();

    expect(mod.getSessionToken()).toBeNull();
    expect(window.localStorage.getItem('va.session-token')).toBe('token-1');
  });

  it('adopts a renewed token from a response header, keeping it persisted', async () => {
    mod.setSessionToken('token-1', { persist: true });
    fetchMock.mockResolvedValue(
      new Response('{}', { status: 200, headers: { 'x-session-token': 'token-2' } })
    );

    await window.fetch('/api/auth/session');

    expect(mod.getSessionToken()).toBe('token-2');
    expect(window.localStorage.getItem('va.session-token')).toBe('token-2');
  });

  it('does not start persisting a renewed token the app had not persisted', async () => {
    mod.setSessionToken('token-1');
    fetchMock.mockResolvedValue(
      new Response('{}', { status: 200, headers: { 'x-session-token': 'token-2' } })
    );

    await window.fetch('/api/auth/session');

    expect(mod.getSessionToken()).toBe('token-2');
    expect(window.localStorage.getItem('va.session-token')).toBeNull();
  });
});
