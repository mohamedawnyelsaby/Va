// src/lib/auth/session-token-client.ts
//
// Browser side of the header session (see src/lib/auth/session-token.ts).
//
// Two jobs:
//  1) Hold the token. It starts in memory only: a browser that keeps the
//     NextAuth cookie needs no JS-readable credential at all, so the token is
//     written to localStorage only after the server confirms the cookie was
//     not kept (via: 'bearer' on /api/auth/session).
//  2) Attach it to our own requests. Rather than editing every fetch() in the
//     app - and missing one - a single wrapper adds the header to same-origin
//     requests that can carry a session: /api/* and page/RSC navigations. That
//     also covers next-auth/react's session poll and Next's own navigation
//     fetches, which use the global fetch. A document load cannot carry a
//     header at all, which is what the sign-in page's silent resume is for.
//
// The wrapper is installed on import (browser only) so it is in place before
// any component effect runs.

const STORAGE_KEY = 'va.session-token';
const RENEWED_HEADER = 'x-session-token';

let memoryToken: string | null = null;
let installed = false;

/** The token in memory, or null. */
export function getSessionToken(): string | null {
  return memoryToken;
}

/** Hold a token in memory. `persist` also writes it to localStorage. */
export function setSessionToken(token: string | null, options: { persist?: boolean } = {}): void {
  memoryToken = token || null;
  try {
    if (!memoryToken) {
      window.localStorage.removeItem(STORAGE_KEY);
    } else if (options.persist) {
      window.localStorage.setItem(STORAGE_KEY, memoryToken);
    }
  } catch {
    // Private mode / storage disabled: the in-memory token still works for
    // this page, the user just signs in again after a reload.
  }
}

/**
 * Write the in-memory token to localStorage. Called once the server has told
 * us the cookie was not kept, so only a browser that needs it keeps one.
 */
export function persistSessionToken(): boolean {
  if (!memoryToken) {return false;}
  try {
    window.localStorage.setItem(STORAGE_KEY, memoryToken);
    return true;
  } catch {
    return false;
  }
}

/** Load a token left by an earlier visit. Returns it, or null. */
export function loadSessionToken(): string | null {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored) {memoryToken = stored;}
  } catch {
    // Ignore: nothing stored that we can read.
  }
  return memoryToken;
}

/**
 * Drop this tab's copy of the token, leaving localStorage alone.
 *
 * The stored token is shared by every tab of this origin, so it is not this
 * tab's to delete just because this tab no longer needs it: a cookie sign-in
 * that succeeded here, or a sign-in attempt that failed here, says nothing
 * about the session a bearer tab is holding. Use clearSessionToken() when the
 * token itself is being ended.
 */
export function forgetSessionToken(): void {
  memoryToken = null;
}

/**
 * Drop the token everywhere: an explicit sign-out, or a session the server has
 * told us is invalid. This is the only path that removes the stored key.
 */
export function clearSessionToken(): void {
  memoryToken = null;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing to clear.
  }
}

function wasPersisted(): boolean {
  try {
    return Boolean(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return false;
  }
}

function isApiRequestOnThisOrigin(input: RequestInfo | URL): boolean {
  try {
    const raw =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.href
          : (input as Request).url;
    const url = new URL(raw, window.location.href);
    if (url.origin !== window.location.origin) {return false;}
    // API calls, always (a dotted API path is still an API path).
    if (url.pathname.startsWith('/api/')) {return true;}
    // Everything else on this origin is a page or an RSC navigation fetch -
    // the middleware needs the session for those too. Build assets are the
    // only thing worth skipping: they need no session and are usually served
    // from a CDN.
    if (url.pathname.startsWith('/_next/')) {return false;}
    return !/\.[a-z0-9]+$/i.test(url.pathname);
  } catch {
    return false;
  }
}

/** Adopt a renewed token the server sent back on any API response. */
function adoptRenewedToken(response: Response): void {
  const renewed = response?.headers?.get(RENEWED_HEADER);
  if (!renewed) {return;}
  const keep = wasPersisted();
  memoryToken = renewed;
  if (keep) {
    try {
      window.localStorage.setItem(STORAGE_KEY, renewed);
    } catch {
      // Keep it in memory for this page.
    }
  }
}

/**
 * Install the fetch wrapper once per page. Safe to call repeatedly.
 */
export function installSessionTokenFetch(): void {
  if (installed) {return;}
  if (typeof window === 'undefined' || typeof window.fetch !== 'function') {return;}
  installed = true;

  const original = window.fetch.bind(window);

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const token = memoryToken;
    if (!token || !isApiRequestOnThisOrigin(input)) {
      return original(input, init);
    }

    const headers = new Headers(
      init?.headers ?? (input instanceof Request ? input.headers : undefined)
    );
    // Never overwrite a caller's own credential.
    if (headers.has('authorization')) {
      return original(input, init);
    }
    headers.set('authorization', `Bearer ${token}`);

    // Add the header on the way out instead of rebuilding the Request: a
    // rebuilt Request re-validates its signal against the fetch
    // implementation's own AbortSignal class and throws when the signal came
    // from another realm. Handing fetch the caller's input with the merged
    // headers keeps the Request's own signal, and init.signal when the caller
    // set one, so either still aborts the request they asked for.
    const response = await original(input, { ...init, headers });

    adoptRenewedToken(response);
    return response;
  };
}

if (typeof window !== 'undefined') {
  loadSessionToken();
  installSessionTokenFetch();
}
