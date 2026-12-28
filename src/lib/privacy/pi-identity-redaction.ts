// src/lib/privacy/pi-identity-redaction.ts
// Scrubbing a deleted account's Pi identity out of the audit trail.
//
// SecurityLog and AuditLog are append-only evidence: who did what, when, from
// where, and whether it worked. They outlive the account, because both
// relations are onDelete: SetNull — the row stays, only userId goes null.
//
// Two writers put the person's Pi identity inside those rows:
//   - auditLog, action 'pi_user_verified'   -> changes { username, uid, verifiedAt }
//     (src/app/api/auth/pi/verify/route.ts)
//   - securityLog, action 'pi_verification_success' -> metadata { requestId, username, verificationTime }
//     (same file)
// After a delete those values named a person who had asked to be forgotten.
//
// The scrub replaces the identity values and nothing else: action, entity,
// timestamp, ip, user agent and the rest of the payload stay, so the trail
// still answers "what happened" without answering "to whom".

/** What an identity value becomes. Deliberately not empty: a blank string
 *  reads as "never recorded", while this says "recorded, then removed". */
export const REDACTED = '[deleted]';

/** Keys that carry a Pi identity. `uid`/`username` are what the writers above
 *  use; the pi-prefixed forms are what a future writer would reach for. */
const IDENTITY_KEYS = new Set(['uid', 'piUid', 'piUID', 'username', 'piUsername']);

const MAX_DEPTH = 6;

interface ScrubResult<T> {
  value: T;
  changed: boolean;
}

function scrub(node: unknown, depth: number): ScrubResult<unknown> {
  if (node === null || typeof node !== 'object' || depth > MAX_DEPTH) {
    return { value: node, changed: false };
  }

  if (Array.isArray(node)) {
    let changed = false;
    const value = node.map((entry) => {
      const result = scrub(entry, depth + 1);
      changed = changed || result.changed;
      return result.value;
    });
    return { value, changed };
  }

  let changed = false;
  const value: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(node as Record<string, unknown>)) {
    if (IDENTITY_KEYS.has(key) && typeof entry === 'string' && entry.length > 0 && entry !== REDACTED) {
      value[key] = REDACTED;
      changed = true;
      continue;
    }
    const result = scrub(entry, depth + 1);
    value[key] = result.value;
    changed = changed || result.changed;
  }
  return { value, changed };
}

/**
 * Scrub a JSON value (SecurityLog.metadata). Returns the original shape with
 * the identity values replaced, and whether anything actually changed so the
 * caller can skip a pointless write.
 */
export function redactJsonValue<T = unknown>(value: T): ScrubResult<T> {
  return scrub(value, 0) as ScrubResult<T>;
}

/**
 * Scrub the identity out of a JSON-text column (AuditLog.changes). A null or
 * unparseable value is returned untouched: this must never corrupt a row it
 * cannot read.
 */
export function redactChanges(changes: string | null): ScrubResult<string | null> {
  if (!changes) {return { value: changes, changed: false };}

  let parsed: unknown;
  try {
    parsed = JSON.parse(changes);
  } catch {
    return { value: changes, changed: false };
  }

  const result = scrub(parsed, 0);
  if (!result.changed) {return { value: changes, changed: false };}
  return { value: JSON.stringify(result.value), changed: true };
}
