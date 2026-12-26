// @vitest-environment node
//
// The destination on this route is whatever the visitor typed. It is their
// text, not ours, so it does not belong in a log line.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { NextRequest } from 'next/server';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.resetModules();
});

describe('GET /api/hotels/search — the typed search text', () => {
  it('never logs what the visitor searched for', async () => {
    vi.stubEnv('RAPIDAPI_KEY', 'test-key');
    vi.resetModules();

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ data: [{ dest_id: 'D1', dest_type: 'city' }] }), { status: 200 })
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: { hotels: [] } }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const spy = vi.spyOn(console, 'log').mockImplementation(() => undefined);

    const { GET } = await import('@/app/api/hotels/search/route');
    const res = await GET(
      new NextRequest('https://va.pi/api/hotels/search?destination=my%20private%20search%20phrase')
    );
    const logged = spy.mock.calls.map((c) => c.map(String).join(' ')).join('\n');

    expect(res.status).toBe(200);
    expect(logged).toContain('Found 0 hotels');
    expect(logged).not.toContain('my private search phrase');
    expect(logged).not.toContain('my%20private');
  });
});
