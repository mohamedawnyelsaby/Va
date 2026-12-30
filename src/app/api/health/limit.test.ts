import { expect, it, vi } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';

const query = vi.hoisted(() => vi.fn());
vi.mock('@/lib/db', () => ({ TX_MAX_WAIT_MS: 10_000, TX_TIMEOUT_MS: 15_000, prisma: { $queryRaw: query } }));
vi.mock('@/lib/rate-limit', () => ({
  checkRateLimit: vi.fn(async () => NextResponse.json({}, { status: 429 })),
}));

import { GET } from './route';

it('limits the plain health check before it touches the database', async () => {
  const response = await GET(new NextRequest('http://localhost/api/health'));
  expect(response.status).toBe(429);
  expect(query).not.toHaveBeenCalled();
});
