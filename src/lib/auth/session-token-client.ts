// src/lib/auth/session-token-client.ts
//
// Browser side of the header session (see src/lib/auth/session-token.ts).
//
// Two jobs:
//  1) Hold the token, in memory and nowhere else (AUTH-2). A browser that keeps
//     the NextAuth cookie needs no JS-readable credential at all, and one that
//     does not keep it still gets no stored copy: anything in localStorage is
//     readable by any script that runs on this origin, which is exactly what an
//     injected script is looking for. The cost is that a bearer session does
//     not survive a reload - the person signs in again - and that trade is
//     deliberate.
//  2) Attach it to our own requests. Rather than editing every fetch() in the
//     app - and missing one - a single wrapper adds the header to same-origin
//     requests that can carry a session: /api/* and page/RSC navigations. That
//     also covers next-auth/react's session poll and Next's own navigation
//     fetches, which use the global fetch. A document load cannot carry a
//     header at all, which is what the sign-in page's silent resume is for.
//
// The wrapper is installed on import (browser only) so it is in place before
// any component effect runs.

const RENEWED_HEADER = 'x-session-token';

let memoryToken: string | null = null;
let installed = false;

/** The token in memory, or null. */
export function getSessionToken(): string | null {
  return memoryToken;
}

/**
 * Hold a token in memory for this page life.
 *
 * `options.persist` is accepted and ignored: the token is never written to
 * storage (AUTH-2). The parameter stays so every call site keeps its shape.
 */
export function setSessionToken(token: string | null, options: { persist?: boolean } = {}): void {
  void options;
  memoryToken = token || null;
}

/**
 * Was: write the in-memory token to localStorage. Now a no-op that reports
 * whether this page still holds a token, kept so the sign-in flow that calls
 * it does not change shape.
 */
export function persistSessionToken(): boolean {
  return memoryToken !== null;
}

/**
 * Was: load a token left by an earlier visit. Nothing is left behind any more,
 * so this reports the in-memory token, which is null on a fresh page.
 */
export function loadSessionToken(): string | null {
  return memoryToken;
}

/**
 * Drop this tab's copy of the token.
 *
 * Kept separate from clearSessionToken() because the two have different call
 * sites (a cookie sign-in that succeeded in this tab, or a sign-in attempt that
 * failed here, says nothing about the session another tab is holding), even
 * though both now only touch memory.
 */
export function forgetSessionToken(): void {
  memoryToken = null;
}

/** Drop the token: an explicit sign-out, or a session the server says is invalid. */
export function clearSessionToken(): void {
  memoryToken = null;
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
  memoryToken = renewed;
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
  installSessionTokenFetch();
}
