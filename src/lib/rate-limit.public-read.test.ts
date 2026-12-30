// @vitest-environment node
//
// The publicRead tier's numbers. 120 requests a minute per client IP: generous
// enough that a person browsing never meets it, tight enough that a loop does.
// This exercises the real limiter (the in-memory path, since no Redis is
// configured in tests), so the number in TIER_CONFIG is what is asserted.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';

vi.mock('@/lib/logger', () => ({ logger: { log: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

import { checkRateLimit } from '@/lib/rate-limit';

// Off Vercel the key comes from the last x-forwarded-for hop (SEC-M4), so that is
// the header that expresses "this client" in a test.
const request = (ip: string) =>
  new NextRequest('https://va.pi/api/hotels', { headers: { 'x-forwarded-for': ip } });

beforeEach(() => {
  vi.stubEnv('UPSTASH_REDIS_REST_URL', '');
  vi.stubEnv('UPSTASH_REDIS_REST_TOKEN', '');
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('the publicRead tier', () => {
  it('allows 120 requests a minute from one address and refuses the 121st', async () => {
    const ip = '203.0.113.10';
    for (let i = 0; i < 120; i++) {
      expect(await checkRateLimit(request(ip), 'publicRead')).toBeNull();
    }

    const refused = await checkRateLimit(request(ip), 'publicRead');
    expect(refused).not.toBeNull();
    expect(refused!.status).toBe(429);
    expect(refused!.headers.get('X-RateLimit-Limit')).toBe('120');
    expect(Number(refused!.headers.get('Retry-After'))).toBeGreaterThan(0);
  });

  it('counts each address separately, so one visitor cannot spend another\'s allowance', async () => {
    const a = '203.0.113.20';
    for (let i = 0; i < 120; i++) {
      await checkRateLimit(request(a), 'publicRead');
    }
    expect(await checkRateLimit(request(a), 'publicRead')).not.toBeNull();
    expect(await checkRateLimit(request('203.0.113.21'), 'publicRead')).toBeNull();
  });

  it('does not share a bucket with the other tiers', async () => {
    const ip = '203.0.113.30';
    for (let i = 0; i < 120; i++) {
      await checkRateLimit(request(ip), 'publicRead');
    }
    expect(await checkRateLimit(request(ip), 'publicRead')).not.toBeNull();
    // The same address still has its own `search` allowance.
    expect(await checkRateLimit(request(ip), 'search')).toBeNull();
  });
});
