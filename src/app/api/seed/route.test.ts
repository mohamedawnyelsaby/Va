// @vitest-environment node
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const m = vi.hoisted(() => ({
  cityCount: vi.fn(),
}));

vi.mock('@/lib/db', () => ({ TX_MAX_WAIT_MS: 10_000, TX_TIMEOUT_MS: 15_000, prisma: { city: { count: m.cityCount } } }));

import { POST } from '@/app/api/seed/route';

const seed = (body: unknown = { secret: 'x' }) =>
  POST(
    new Request('http://localhost/api/seed', {
      method: 'POST',
      body: JSON.stringify(body),
    })
  );

beforeEach(() => {
  vi.clearAllMocks();
  m.cityCount.mockResolvedValue(0);
});
afterEach(() => vi.unstubAllEnvs());

describe('POST /api/seed — production refusal', () => {
  it.each([
    ['NODE_ENV', 'production'],
    ['APP_ENV', 'production'],
    ['VERCEL_ENV', 'production'],
    ['RAILWAY_ENVIRONMENT', 'production'],
  ])('refuses with 403 when %s is %s, before reading the secret', async (key, value) => {
    vi.stubEnv(key, value);
    vi.stubEnv('SEED_SECRET', 'the-right-secret');
    const res = await seed({ secret: 'the-right-secret' });
    expect(res.status).toBe(403);
    expect(m.cityCount).not.toHaveBeenCalled();
  });

  it('ignores ALLOW_PROD_SEED — no env value re-opens seeding in production', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('ALLOW_PROD_SEED', 'true');
    vi.stubEnv('SEED_SECRET', 'the-right-secret');
    const res = await seed({ secret: 'the-right-secret' });
    expect(res.status).toBe(403);
    expect(m.cityCount).not.toHaveBeenCalled();
  });
});

describe('POST /api/seed — development behaviour', () => {
  it('answers 500 when SEED_SECRET is not configured', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('SEED_SECRET', '');
    expect((await seed()).status).toBe(500);
  });

  it('answers 401 for a wrong secret', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('SEED_SECRET', 'the-right-secret');
    expect((await seed({ secret: 'wrong' })).status).toBe(401);
    expect(m.cityCount).not.toHaveBeenCalled();
  });

  it('runs in development with the right secret', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('SEED_SECRET', 'the-right-secret');
    m.cityCount.mockResolvedValue(3);
    const res = await seed({ secret: 'the-right-secret' });
    expect(res.status).toBe(200);
    expect((await res.json()).message).toBe('Database already has data');
  });
});
