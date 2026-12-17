// src/lib/plan/share.ts
// A shared plan is a read-only page at /[locale]/t/<token>. The token is
// random, unrelated to the trip id, and never leaves the server except to the
// owner. Turning sharing off is one column, so a link dies on the next request.

export const SHARE_TOKEN_LENGTH = 32;
const SHARE_TOKEN_RE = /^[a-f0-9]{32}$/;

export function newShareToken(): string {
  const bytes = new Uint8Array(SHARE_TOKEN_LENGTH / 2);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function isShareToken(value: string): boolean {
  return SHARE_TOKEN_RE.test(value);
}

/**
 * The one query a shared page may use. It is deliberately narrow: an archived
 * trip, a disabled share or an unknown token all return nothing, so revoking
 * sharing needs no cleanup and leaks nothing.
 */
export function shareLookupWhere(token: string) {
  return { shareToken: token, shareEnabled: true, status: 'active' };
}
