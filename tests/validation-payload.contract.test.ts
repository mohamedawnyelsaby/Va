// @vitest-environment node
//
// SEC-M5: the validation error payload is a user-facing contract.
//
// A zod major changes what a client sees when a request body is invalid, and
// the API returns zod's own text and issue objects on two of its routes. This
// test pins the exact shape the API answers with, before and after the zod 4
// bump, so the upgrade cannot move the response body silently:
//
//   - public:         POST /api/plan/generate  -> 400 { error, issues[] }
//                     (the issues array is zod's own objects, sliced to 6)
//   - authenticated:  POST /api/favorites      -> 400 { error }
//                     (the message is zod's own message for the first issue)
//
// The zod 3.22.4 -> 4.6.7 bump moved the wording and, on the public route, one
// field of each issue object. Captured before and after, the exact diff is:
//
//   public   keys/status/paths  unchanged (400, { error, issues }, ['brief'], ['requestId'])
//            message            "Required" -> "Invalid input: expected object, received undefined"
//                               "Required" -> "Invalid input: expected string, received undefined"
//            issue object       dropped `received`, kept `expected` and `code: invalid_type`
//   auth     keys/status        unchanged (400, { error })
//            message            "Required" -> "Invalid input: expected string, received undefined"
//
// That is accepted, not silently passed: the same keys, status and message path
// survive, and nothing in the app renders the message text (`/api/plan/generate`
// callers branch on `error === 'invalid_brief'`; `use-favorite.ts` ignores the
// error body on a failed save), so no screen changes. The new wording is also
// more specific for anyone else calling the API. This test pins the new values
// so a later change has to be deliberate.
import { describe, it, expect, vi } from 'vitest';

vi.mock('@/lib/rate-limit', () => ({ checkRateLimit: vi.fn().mockResolvedValue(null) }));
vi.mock('@/lib/db', () => ({
  TX_MAX_WAIT_MS: 10_000,
  TX_TIMEOUT_MS: 15_000,
  prisma: {},
}));
vi.mock('@/lib/auth/session', () => ({ getSession: vi.fn().mockResolvedValue(null) }));
vi.mock('@/lib/auth/guards', () => ({ requireUser: vi.fn().mockResolvedValue({ userId: 'u1' }) }));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), warn: vi.fn(), log: vi.fn() } }));
vi.mock('@/lib/monitoring/sentry', () => ({
  captureException: vi.fn(),
  captureMessage: vi.fn(),
}));

import { POST as planGenerate } from '@/app/api/plan/generate/route';
import { POST as favoritesPost } from '@/app/api/favorites/route';

const post = (url: string, body: unknown) =>
  new Request(url, { method: 'POST', body: JSON.stringify(body) });

describe('public route: POST /api/plan/generate invalid body', () => {
  it('answers 400 with error=invalid_brief and zod issues', async () => {
    const res = await planGenerate(post('http://localhost/api/plan/generate', {}) as never);
    expect(res.status).toBe(400);
    const json = await res.json();

    // Same keys, same status.
    expect(Object.keys(json).sort()).toEqual(['error', 'issues']);
    expect(json.error).toBe('invalid_brief');
    expect(Array.isArray(json.issues)).toBe(true);
    expect(json.issues.length).toBeGreaterThan(0);

    // Same message path: each issue carries a path and a message, and the
    // first issue is the missing `brief`.
    for (const issue of json.issues) {
      expect(typeof issue.message).toBe('string');
      expect(Array.isArray(issue.path)).toBe(true);
    }
    expect(json.issues[0].path).toEqual(['brief']);
    expect(json.issues[0].code).toBe('invalid_type');
    expect(json.issues[0].expected).toBe('object');
    expect(json.issues[0].message).toBe('Invalid input: expected object, received undefined');
    expect(json.issues[1].message).toBe('Invalid input: expected string, received undefined');
    expect(json.issues.map((i: { path: (string | number)[] }) => i.path.join('.'))).toEqual([
      'brief',
      'requestId',
    ]);
  });
});

describe('authenticated route: POST /api/favorites invalid body', () => {
  it('answers 400 with the first issue message and no other keys', async () => {
    const res = await favoritesPost(post('http://localhost/api/favorites', {}) as never);
    expect(res.status).toBe(400);
    const json = await res.json();

    expect(Object.keys(json)).toEqual(['error']);
    expect(typeof json.error).toBe('string');
    // Pinned wording (zod 4). Was "Required" on zod 3.22.4 - see the header.
    expect(json.error).toBe('Invalid input: expected string, received undefined');
  });
});
