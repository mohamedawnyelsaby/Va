// @vitest-environment node
//
// The platform API may not export a retrying create path. makeRequest retries,
// and retrying POST /v2/payments is how one refund becomes two payments from the
// app wallet: a2u.ts says a create must never be retried. The function that did
// that had no caller, so it is deleted rather than left as a trap (PAY-11).
import { describe, it, expect, beforeAll } from 'vitest';

beforeAll(() => {
  process.env.PI_API_KEY ??= 'ci-build-placeholder';
  process.env.PI_SECRET_KEY ??= 'ci-build-placeholder';
  process.env.NEXT_PUBLIC_PI_APP_ID ??= 'ci-build-placeholder';
});

describe('platform-api exports', () => {
  it('has no retrying create path', async () => {
    const mod = await import('./platform-api');
    expect(Object.keys(mod)).not.toContain('createA2UPayment');
  });
});
