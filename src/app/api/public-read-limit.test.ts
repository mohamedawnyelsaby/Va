// @vitest-environment node
//
// The eight public read routes are what a signed-out visitor can read, and
// therefore what a script can hammer: cities, hotels, hotels/[id], attractions,
// attractions/[id], restaurants, restaurants/[id] and the reviews list. Each one
// now asks the rate limiter first, and answers 429 before it touches the
// database.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';

const m = vi.hoisted(() => {
  const state = { reads: 0 };
  const model = () => ({
    findMany: vi.fn(async () => { state.reads += 1; return []; }),
    findFirst: vi.fn(async () => { state.reads += 1; return null; }),
    findUnique: vi.fn(async () => { state.reads += 1; return null; }),
    count: vi.fn(async () => { state.reads += 1; return 0; }),
    aggregate: vi.fn(async () => { state.reads += 1; return { _avg: {}, _count: {} }; }),
    groupBy: vi.fn(async () => { state.reads += 1; return []; }),
  });
  const models = new Map<string, ReturnType<typeof model>>();
  return { checkRateLimit: vi.fn(), state, models, model };
});

vi.mock('@/lib/rate-limit', () => ({ checkRateLimit: m.checkRateLimit }));
vi.mock('@/lib/db', () => ({
  TX_MAX_WAIT_MS: 10_000, TX_TIMEOUT_MS: 15_000, prisma: new Proxy(
    {},
    {
      get: (_target, name: string) => {
        if (!m.models.has(name)) {m.models.set(name, m.model());}
        return m.models.get(name)!;
      },
    }
  ),
}));

import { GET as cities } from '@/app/api/cities/route';
import { GET as hotels } from '@/app/api/hotels/route';
import { GET as hotel } from '@/app/api/hotels/[id]/route';
import { GET as attractions } from '@/app/api/attractions/route';
import { GET as attraction } from '@/app/api/attractions/[id]/route';
import { GET as restaurants } from '@/app/api/restaurants/route';
import { GET as restaurant } from '@/app/api/restaurants/[id]/route';
import { GET as reviews } from '@/app/api/reviews/route';

const list = (get: (request: NextRequest) => Promise<Response>, url: string) => () =>
  get(new NextRequest(url)) as unknown as Promise<Response>;

const detail = (
  get: (request: NextRequest, context: { params: Promise<{ id: string }> }) => Promise<Response>,
  url: string
) => () => get(new NextRequest(url), { params: Promise.resolve({ id: 'x1' }) }) as unknown as Promise<Response>;

const cases: [string, () => Promise<Response>][] = [
  ['GET /api/cities', list(cities, 'https://va.pi/api/cities')],
  ['GET /api/hotels', list(hotels, 'https://va.pi/api/hotels')],
  ['GET /api/hotels/[id]', detail(hotel, 'https://va.pi/api/hotels/x1')],
  ['GET /api/attractions', list(attractions, 'https://va.pi/api/attractions')],
  ['GET /api/attractions/[id]', detail(attraction, 'https://va.pi/api/attractions/x1')],
  ['GET /api/restaurants', list(restaurants, 'https://va.pi/api/restaurants')],
  ['GET /api/restaurants/[id]', detail(restaurant, 'https://va.pi/api/restaurants/x1')],
  ['GET /api/reviews', list(reviews, 'https://va.pi/api/reviews?itemId=x1&itemType=hotel')],
];

beforeEach(() => {
  vi.clearAllMocks();
  m.state.reads = 0;
});

describe('the public read routes are rate limited', () => {
  it.each(cases)('%s asks the publicRead tier before it reads anything', async (_name, invoke) => {
    const limited = NextResponse.json({ error: 'Too many requests. Please try again shortly.' }, { status: 429 });
    m.checkRateLimit.mockResolvedValue(limited);

    const res = await invoke();

    expect(m.checkRateLimit).toHaveBeenCalledTimes(1);
    const [request, tier] = m.checkRateLimit.mock.calls[0];
    expect(request).toBeInstanceOf(NextRequest);
    expect(tier).toBe('publicRead');
    // The limit answers before any work: no query was made for a refused caller.
    expect(res.status).toBe(429);
    expect(m.state.reads).toBe(0);
  });

  it.each(cases)('%s still answers a normal visitor', async (_name, invoke) => {
    m.checkRateLimit.mockResolvedValue(null);
    const res = await invoke();
    expect(res.status).not.toBe(429);
    expect(m.checkRateLimit).toHaveBeenCalledTimes(1);
  });
});
