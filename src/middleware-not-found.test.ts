// @vitest-environment node
//
// Defect these guard: a path that does not exist rendered Next's own 404 -
// a blank page with no header, no footer, an empty lang and English text under
// /ar - and every not-found state answered 200.
import { describe, it, expect, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import { middleware } from '@/middleware';

const visit = (path: string) => middleware(new NextRequest(`http://localhost${path}`));
const rewrittenTo = (res: Response) =>
  new URL(res.headers.get('x-middleware-rewrite') ?? '', 'http://localhost').pathname;

describe('a path the app does not have', () => {
  it('answers 404 instead of 200', async () => {
    const res = await visit('/en/this-page-does-not-exist');
    expect(res.status).toBe(404);
  });

  it('renders the app 404 inside the layout, not the default page', async () => {
    expect(rewrittenTo(await visit('/en/this-page-does-not-exist'))).toBe('/en/404');
  });

  it('keeps the language of the URL', async () => {
    const res = await visit('/ar/this-page-does-not-exist');
    expect(res.status).toBe(404);
    expect(rewrittenTo(res)).toBe('/ar/404');
  });

  it('catches a dead URL several segments deep', async () => {
    expect(rewrittenTo(await visit('/en/no/such/page'))).toBe('/en/404');
  });

  it('leaves every real page alone', async () => {
    for (const path of ['/en', '/en/', '/ar', '/en/hotels', '/en/cities', '/en/search', '/en/about', '/en/auth/signin', '/en/plan']) {
      const res = await visit(path);
      expect(res.headers.get('x-middleware-rewrite'), path).toBeNull();
    }
  });
});

describe('a page whose content does not exist', () => {
  afterEach(() => { delete process.env.CATALOG_OPEN; });

  it.each(['/en/restaurants', '/ar/restaurants', '/en/attractions', '/ar/attractions'])(
    'answers 404 for the switched-off vertical %s',
    async (path) => {
      const res = await visit(path);
      const locale = path.split('/')[1];
      expect(res.status).toBe(404);
      expect(rewrittenTo(res)).toBe(`/${locale}/404`);
    }
  );

  it('answers 404 for a hotel detail URL while the catalogue is closed', async () => {
    const res = await visit('/en/hotels/does-not-exist-12345');
    expect(res.status).toBe(404);
    expect(rewrittenTo(res)).toBe('/en/404');
  });

  it('still serves the hotel list', async () => {
    expect((await visit('/en/hotels')).status).toBe(200);
    expect((await visit('/ar/hotels/')).status).toBe(200);
  });

  it('leaves a hotel detail URL alone once the catalogue is open', async () => {
    // Known residual, and the reason this check is a catalogue gate rather than
    // a database lookup: with real listings, whether an id exists is only known
    // server-side, and middleware cannot ask. Fixing that case means the detail
    // route has to learn the answer before the response starts.
    process.env.CATALOG_OPEN = 'true';
    const res = await visit('/en/hotels/does-not-exist-12345');
    expect(res.headers.get('x-middleware-rewrite')).toBeNull();
  });
});
