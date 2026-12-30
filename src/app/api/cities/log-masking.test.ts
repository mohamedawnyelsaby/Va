// @vitest-environment node
//
// A route that logs a caught error is the place where a whole database row can
// end up in the log: a Prisma validation error prints the arguments of the
// failing query, and those arguments are a person's data. The log may say what
// failed, never what the values were.
import { describe, it, expect, vi, afterEach } from 'vitest';
import type { NextRequest } from 'next/server';

const m = vi.hoisted(() => ({ cityFindMany: vi.fn(), cityCount: vi.fn() }));

vi.mock('@/lib/db', () => ({
  TX_MAX_WAIT_MS: 10_000, TX_TIMEOUT_MS: 15_000, prisma: { city: { findMany: m.cityFindMany, count: m.cityCount } },
}));

import { GET } from '@/app/api/cities/route';

afterEach(() => {
  vi.restoreAllMocks();
});

// An Error's message is not enumerable, so JSON.stringify(error) is `{}` and a
// capture built on it would compare against nothing. Render the message and
// the stack, which is where a leaked value actually appears.
const render = (a: unknown): string => {
  if (a instanceof Error) {return `${a.name}: ${a.message}\n${a.stack ?? ''}`;}
  return typeof a === 'string' ? a : JSON.stringify(a);
};

describe('GET /api/cities — the error log line', () => {
  it('never logs the arguments of the failing query', async () => {
    m.cityCount.mockResolvedValue(0);
    m.cityFindMany.mockRejectedValue(
      Object.assign(
        new Error(
          'Invalid `prisma.city.findMany()` invocation in\n' +
            '/app/src/app/api/cities/route.ts:42:18\n\n' +
            'Argument `where`: Invalid value provided. Expected String, provided "victim@example.com".'
        ),
        { name: 'PrismaClientValidationError' }
      )
    );

    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const res = await GET(new Request('http://localhost/api/cities') as unknown as NextRequest);
    const logged = spy.mock.calls.map((c) => c.map(render).join(' ')).join('\n');

    expect(res.status).toBe(500);
    expect(logged).toContain('Cities API error:');
    expect(logged).not.toContain('victim@example.com');
    expect(logged).toContain('PrismaClientValidationError');
  });
});
