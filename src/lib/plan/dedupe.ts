// src/lib/plan/dedupe.ts
// A slow generation that succeeds after the browser gave up must not create a
// second trip when the traveller presses Try again. The client sends the same
// requestId for a retry of the same brief; the first answer is kept for ten
// minutes and handed back instead of asking the model twice.
//
// Per instance, in memory, on purpose: a miss only costs a duplicate plan, and
// a shared store would be a new dependency for a rare case.

export const DEDUPE_TTL_MS = 10 * 60 * 1000;
const MAX_ENTRIES = 200;

export interface DedupeEntry<T> {
  at: number;
  value: T;
}

const store = new Map<string, DedupeEntry<unknown>>();

export function remember<T>(requestId: string, value: T, now: number = Date.now()): void {
  if (store.size >= MAX_ENTRIES) {
    for (const [key, entry] of store) {
      if (now - entry.at > DEDUPE_TTL_MS) {store.delete(key);}
    }
    if (store.size >= MAX_ENTRIES) {store.clear();}
  }
  store.set(requestId, { at: now, value });
}

export function recall<T>(requestId: string, now: number = Date.now()): T | null {
  const entry = store.get(requestId);
  if (!entry) {return null;}
  if (now - entry.at > DEDUPE_TTL_MS) {
    store.delete(requestId);
    return null;
  }
  return entry.value as T;
}

export function forgetAll(): void {
  store.clear();
}
