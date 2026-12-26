// src/lib/log-redact.ts
//
// Server logs leave the machine: the platform ships them to a log store and
// whoever is on call reads them. An IP address, a Pi uid or an internal user id
// is personal data there exactly as much as it is in the database, and a raw
// error object can carry a whole row with it (Prisma prints the arguments of
// the failing query, a provider error carries its response body).
//
// Two helpers, used everywhere instead of the raw value:
//
//   hashId(value)   a short keyed hash (HMAC-SHA256 with a secret the
//                   deployment already has). The same input always produces the
//                   same tag, so one request can still be followed across log
//                   lines, but the log cannot be turned back into the IP or the
//                   uid without the secret.
//
//   safeError(err)  name, code and a redacted, length-capped message. Never the
//                   error object itself.

import crypto from 'crypto';

/** How much of the HMAC is kept: 12 hex chars is plenty to follow a request. */
const ID_HASH_LENGTH = 12;

/** Longest message one log line may carry. */
const MAX_MESSAGE_LENGTH = 200;

/**
 * The HMAC key. It has to be a secret the deployment already has, so masking
 * never depends on a new environment variable being set: NEXTAUTH_SECRET is
 * required by src/lib/config/validate-env.ts, and the rest are fallbacks for a
 * machine that has not set one (local dev, unit tests). A fallback makes the
 * tag weaker, never the value readable.
 */
function hashKey(): string {
  return (
    process.env.NEXTAUTH_SECRET ||
    process.env.PI_SECRET_KEY ||
    process.env.PI_API_KEY ||
    'va-log-redact-unsalted'
  );
}

/**
 * A short, stable, keyed tag for an IP address, a Pi uid or an internal user
 * id. Use it wherever the value would otherwise be interpolated into a log
 * line. An empty value, and the literal `unknown` a missing header produces,
 * stay `unknown` so the log line still reads.
 */
export function hashId(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value).trim();
  if (!raw || raw === 'unknown') {return 'unknown';}
  return crypto.createHmac('sha256', hashKey()).update(raw).digest('hex').slice(0, ID_HASH_LENGTH);
}

/** What a log line is allowed to say about an error. */
export interface SafeError {
  name: string;
  code?: string;
  message: string;
}

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
/** Tokens, keys, session ids: anything long enough to be a credential. */
const LONG_TOKEN = /[A-Za-z0-9_\-+/=]{32,}/g;
/** A JSON object inside a message is a response body or an argument dump. */
const JSON_OBJECT = /\{[^{}]{0,500}\}/g;

/**
 * The parts of a Prisma message that are not the message: the "invocation in"
 * header, the call site (`/app/src/x.ts:12:34`) and the code frame under it.
 */
function isInvocationNoise(line: string): boolean {
  return (
    /invocation in/.test(line) ||
    /^\s*\S*[\\/][^\s]*:\d+:\d+\s*$/.test(line) ||
    /^\s*\d+\s*\|/.test(line) ||
    /^\s*[→|]/.test(line)
  );
}

/**
 * A message that is safe to log: no invocation frame, no JSON blob, no email
 * address, no long token, capped at MAX_MESSAGE_LENGTH.
 */
export function redactMessage(raw: string): string {
  let text = raw
    .split(/\r?\n/)
    .filter((line) => !isInvocationNoise(line))
    .join(' ');
  // Nested objects need more than one pass; three covers anything realistic.
  for (let pass = 0; pass < 3; pass++) {text = text.replace(JSON_OBJECT, '[object]');}
  text = text
    .replace(EMAIL, '[email]')
    .replace(LONG_TOKEN, '[redacted]')
    .replace(/\s+/g, ' ')
    .trim();
  return text.length > MAX_MESSAGE_LENGTH ? `${text.slice(0, MAX_MESSAGE_LENGTH)}…` : text;
}

/**
 * The one way to log an error. Pass the result where the error object used to
 * go: `logger.error('[x] failed:', safeError(error))`.
 */
export function safeError(error: unknown): SafeError {
  const source = (typeof error === 'object' && error !== null ? error : {}) as {
    name?: unknown;
    code?: unknown;
    message?: unknown;
  };
  const name = typeof source.name === 'string' && source.name ? source.name : typeof error;
  const message =
    typeof source.message === 'string' ? source.message : typeof error === 'string' ? error : '';
  const safe: SafeError = { name, message: redactMessage(message) };
  if (typeof source.code === 'string' && source.code) {safe.code = source.code.slice(0, 40);}
  return safe;
}
