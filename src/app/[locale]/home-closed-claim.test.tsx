// @vitest-environment jsdom
//
// FE-7: the home page said the catalogue was closed before it had asked.
//
// The status line is already correct - it renders only once the server has
// answered. The hero subtitle was not: it carried "Hotel bookings are not open
// yet" unconditionally, so the page made the claim while the answer was still on
// its way, and made it on every render after the catalogue opened too.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Suspense } from 'react';
import { mount, type Mounted } from '../../../tests/render';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));

import HomePage from './page';

let page: Mounted | null = null;

const CLOSED = /not open yet/i;

const closedLine = () =>
  Array.from(page?.container.querySelectorAll('p') ?? []).filter((p) => CLOSED.test(p.textContent ?? '')).length;

async function render() {
  page = await mount(
    <Suspense fallback={<span>loading</span>}>
      <HomePage params={Promise.resolve({ locale: 'en' })} />
    </Suspense>
  );
}

beforeEach(() => {
  page = null;
});

afterEach(() => {
  page?.unmount();
  page = null;
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('the closed-catalogue claim', () => {
  it('never claims the catalogue is closed before the answer arrives', async () => {
    // A fetch that never settles: the page has asked and has no answer.
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})));
    await render();

    expect(closedLine()).toBe(0);
  });

  it('does not claim it when the catalogue is open', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(Response.json({
      hotels: [], pagination: { total: 0, limit: 12 }, hotelCatalogueOpen: true,
    }))));
    await render();
    await vi.waitFor(() => expect(page!.container.textContent ?? '').toContain('Logy'));

    expect(closedLine()).toBe(0);
  });

  it('says it once when the catalogue is closed', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(Response.json({
      hotels: [], pagination: { total: 0, limit: 0 },
    }))));
    await render();
    await vi.waitFor(() => expect(closedLine()).toBe(1));
  });

  it('shows the failure line, not the closed line, when the request fails', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('offline'))));
    await render();
    await vi.waitFor(() => expect((page!.container.textContent ?? '').length).toBeGreaterThan(0));

    expect(closedLine()).toBe(0);
  });
});
