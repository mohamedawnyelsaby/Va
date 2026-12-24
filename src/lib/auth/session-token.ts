// src/lib/auth/session-token.ts
//
// A signed, short-lived session token a client can carry in an
// `Authorization: Bearer` header.
//
// WHY THIS EXISTS
// The app is served from https://va-mainnet.vercel.app but runs inside an
// iframe on https://va1891.pinet.com, a different registrable domain. The
// NextAuth session cookie is therefore a *third-party* cookie, and any browser
// that blocks third-party cookies (Safari and Firefox by default, Chrome with
// 3P cookies disabled) drops it. Pi verification then succeeds server-side, the
// cookie is set, and the next request already has no session.
//
// This token is the same session, transported where third-party cookie blocking
// cannot reach it: the JSON body of the verify response, then a request header.
// The cookie path is untouched and still used by every browser that keeps it.
//
// FORMAT
//   va1.<base64url(header)>.<base64url(payload)>.<base64url(signature)>
//   header  = {"alg":"HS256","typ":"JWT"}
//   payload = { v: 1, sub, role, tier, sv, iat, exp }
//   signature = HMAC-SHA256 over "va1.<header>.<payload>"
//
// KEY
// The HMAC key is derived from the existing NEXTAUTH_SECRET with an HMAC
// ("va-session-token-v1" as the label), so no second secret has to be
// provisioned and the token can never be confused with a NextAuth JWE, which
// encrypts with HKDF-derived keys and is not a raw HMAC of the secret.
//
// PAYLOAD CONTENTS
// Exactly what the cookie session already carries and nothing more: the user
// id, role, tier, the session-version fingerprint (`sv`, the same value the
// jwt callback stores), and issued-at / expiry. No email, no Pi token, no
// wallet address, no password material. The payload is signed, not encrypted,
// so the browser can read its own session data - which it already can.
//
// EDGE-SAFE
// Only WebCrypto (globalThis.crypto.subtle) and no node:crypto, because
// src/middleware.ts verifies this same token in the edge runtime.

/** Prefix that identifies this token format. Anything else is not ours. */
export const SESSION_TOKEN_PREFIX = 'va1';

/** How long a token lives. Short on purpose: it is a JS-readable credential. */
export const SESSION_TOKEN_TTL_SECONDS = 12 * 60 * 60;

/** A token older than this is re-issued when the client asks for its session. */
export const SESSION_TOKEN_RENEW_AFTER_SECONDS = SESSION_TOKEN_TTL_SECONDS / 2;

/** Tolerated clock difference between the issuer and the verifier, in seconds. */
const CLOCK_SKEW_SECONDS = 300;

const KEY_LABEL = 'va-session-token-v1';
const ALG = 'HS256';

export interface SessionTokenClaims {
  /** User id (also the standard `sub` claim). */
  sub: string;
  role: string;
  tier: string;
  /** Fingerprint of the credentials this session was issued against. */
  sv: string;
  /**
   * The user's `sessionVersion` when this token was issued. Absent on tokens
   * minted before that column existed, and absent means 0 - the column's
   * default - so shipping this signs nobody out. A "sign out everywhere"
   * increments the column and every token carrying an older number stops
   * working.
   */
  sessionVersion?: number;
  iat: number;
  exp: number;
}

export interface SessionTokenInput {
  userId: string;
  role?: string | null;
  tier?: string | null;
  sv: string;
  /** The user's current `sessionVersion`. Absent or null is written as 0. */
  sessionVersion?: number | null;
}

const B64URL_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

function toBase64Url(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = bytes[i + 1];
    const b2 = bytes[i + 2];
    out += B64URL_ALPHABET[b0 >> 2];
    out += B64URL_ALPHABET[((b0 & 0b11) << 4) | ((b1 ?? 0) >> 4)];
    if (b1 === undefined) {break;}
    out += B64URL_ALPHABET[((b1 & 0b1111) << 2) | ((b2 ?? 0) >> 6)];
    if (b2 === undefined) {break;}
    out += B64URL_ALPHABET[b2 & 0b111111];
  }
  return out;
}

function fromBase64Url(value: string): Uint8Array | null {
  const out: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const ch of value) {
    const index = B64URL_ALPHABET.indexOf(ch);
    if (index < 0) {return null;}
    buffer = (buffer << 6) | index;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out.push((buffer >> bits) & 0xff);
    }
  }
  return new Uint8Array(out);
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function webcrypto(): Crypto | null {
  const c = (globalThis as { crypto?: Crypto }).crypto;
  return c && c.subtle ? c : null;
}

/** HMAC key derived from the app secret. Null when the secret or WebCrypto is missing. */
async function signingKey(secret: string): Promise<CryptoKey | null> {
  if (!secret) {return null;}
  const cryptoImpl = webcrypto();
  if (!cryptoImpl) {return null;}
  try {
    const base = await cryptoImpl.subtle.importKey(
      'raw',
      encoder.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const derived = await cryptoImpl.subtle.sign('HMAC', base, encoder.encode(KEY_LABEL));
    return await cryptoImpl.subtle.importKey('raw', derived, { name: 'HMAC', hash: 'SHA-256' }, false, [
      'sign',
      'verify',
    ]);
  } catch {
    return null;
  }
}

function isClaimNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/**
 * Issue a token for one user. Returns null when no secret is configured
 * (fail closed: the caller then simply returns the cookie-only response).
 */
export async function signSessionToken(
  input: SessionTokenInput,
  secret: string,
  nowMs: number = Date.now()
): Promise<string | null> {
  const userId = input.userId?.trim();
  if (!userId || !input.sv) {return null;}

  const key = await signingKey(secret);
  if (!key) {return null;}

  const issuedAt = Math.floor(nowMs / 1000);
  const claims: SessionTokenClaims & { v: 1 } = {
    v: 1,
    sub: userId,
    role: input.role || 'user',
    tier: input.tier || 'free',
    sv: input.sv,
    sessionVersion: input.sessionVersion ?? 0,
    iat: issuedAt,
    exp: issuedAt + SESSION_TOKEN_TTL_SECONDS,
  };

  const header = toBase64Url(encoder.encode(JSON.stringify({ alg: ALG, typ: 'JWT' })));
  const payload = toBase64Url(encoder.encode(JSON.stringify(claims)));
  const signingInput = `${SESSION_TOKEN_PREFIX}.${header}.${payload}`;
  const signature = await webcrypto()!.subtle.sign('HMAC', key, encoder.encode(signingInput));
  return `${signingInput}.${toBase64Url(new Uint8Array(signature))}`;
}

/**
 * Verify a token: format, algorithm, signature, expiry and claim shape.
 * Returns the claims, or null for anything that is not a valid live token.
 * Never throws.
 */
export async function verifySessionToken(
  token: string | null | undefined,
  secret: string,
  nowMs: number = Date.now()
): Promise<SessionTokenClaims | null> {
  if (!token || !secret) {return null;}
  if (token.length > 4096) {return null;}

  const parts = token.split('.');
  if (parts.length !== 4 || parts[0] !== SESSION_TOKEN_PREFIX) {return null;}
  const [, headerPart, payloadPart, signaturePart] = parts;
  if (!headerPart || !payloadPart || !signaturePart) {return null;}

  const headerBytes = fromBase64Url(headerPart);
  const payloadBytes = fromBase64Url(payloadPart);
  const signatureBytes = fromBase64Url(signaturePart);
  if (!headerBytes || !payloadBytes || !signatureBytes) {return null;}

  let header: { alg?: unknown; typ?: unknown };
  try {
    header = JSON.parse(decoder.decode(headerBytes));
  } catch {
    return null;
  }
  // Pin the algorithm: never let a token choose how it is verified.
  if (!header || header.alg !== ALG) {return null;}

  const key = await signingKey(secret);
  if (!key) {return null;}

  let signatureOk = false;
  try {
    signatureOk = await webcrypto()!.subtle.verify(
      'HMAC',
      key,
      new Uint8Array(signatureBytes),
      encoder.encode(`${SESSION_TOKEN_PREFIX}.${headerPart}.${payloadPart}`)
    );
  } catch {
    return null;
  }
  if (!signatureOk) {return null;}

  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(decoder.decode(payloadBytes));
  } catch {
    return null;
  }
  if (!raw || typeof raw !== 'object') {return null;}
  if (raw.v !== 1) {return null;}
  if (typeof raw.sub !== 'string' || !raw.sub) {return null;}
  if (typeof raw.role !== 'string' || typeof raw.tier !== 'string') {return null;}
  if (typeof raw.sv !== 'string' || !raw.sv) {return null;}
  // Optional on purpose: a token minted before the claim existed carries no
  // number and counts as 0, the column's default.
  if (raw.sessionVersion !== undefined) {
    if (!isClaimNumber(raw.sessionVersion) || !Number.isInteger(raw.sessionVersion) || raw.sessionVersion < 0) {
      return null;
    }
  }
  if (!isClaimNumber(raw.iat) || !isClaimNumber(raw.exp)) {return null;}

  const nowSeconds = Math.floor(nowMs / 1000);
  if (raw.exp <= nowSeconds) {return null;}
  if (raw.iat > nowSeconds + CLOCK_SKEW_SECONDS) {return null;}

  return {
    sub: raw.sub,
    role: raw.role,
    tier: raw.tier,
    sv: raw.sv,
    ...(raw.sessionVersion === undefined ? {} : { sessionVersion: raw.sessionVersion }),
    iat: raw.iat,
    exp: raw.exp,
  };
}

/** True when a live token is old enough that the client should be given a fresh one. */
export function shouldRenewSessionToken(claims: SessionTokenClaims, nowMs: number = Date.now()): boolean {
  return claims.exp * 1000 - nowMs <= SESSION_TOKEN_RENEW_AFTER_SECONDS * 1000;
}

/**
 * Read the token out of an `Authorization` header value.
 * Only the `Bearer` scheme is accepted, and only a single well-formed token.
 */
export function readBearerToken(headerValue: string | null | undefined): string | null {
  if (!headerValue) {return null;}
  const match = /^bearer[ \t]+(\S+)[ \t]*$/i.exec(headerValue.trim());
  if (!match) {return null;}
  return match[1] || null;
}
