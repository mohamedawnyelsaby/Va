// @vitest-environment jsdom
//
// The saved card was a link to /[locale]/hotels/[id] (or /attractions/[id],
// /restaurants/[id]) no matter what. While the catalogue is closed that page
// answers 404, so tapping a saved place left the app on a dead page. When the
// detail page cannot render the card is no longer a link, it says so in the
// page's language, and the heart still removes it.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { mount, type Mounted } from '../../../../tests/render';

vi.mock('next-auth/react', () => ({ useSession: () => ({ status: 'authenticated' }) }));
vi.mock('next/navigation', () => ({ useParams: () => ({ locale: 'en' }) }));

import FavoritesPage from './page';

const UNAVAILABLE = {
  favoriteId: 'fav-1',
  itemId: 'hotel-1',
  itemType: 'hotel',
  name: 'Nile View Hotel',
  city: 'Cairo',
  country: 'Egypt',
  detailAvailable: false,
};

const AVAILABLE = {
  favoriteId: 'fav-2',
  itemId: 'hotel-2',
  itemType: 'hotel',
  name: 'Red Sea Resort',
  city: 'Hurghada',
  country: 'Egypt',
  detailAvailable: true,
};

function jsonResponse(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response;
}

let page: Mounted | null = null;
let deleted: unknown[] = [];

beforeEach(() => {
  deleted = [];
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    if (init?.method === 'DELETE') {
      deleted.push(JSON.parse(String(init.body)));
      return jsonResponse({ success: true });
    }
    return jsonResponse({ favorites: [UNAVAILABLE, AVAILABLE] });
  }));
});

afterEach(() => {
  page?.unmount();
  page = null;
  vi.unstubAllGlobals();
});

async function render(locale: string) {
  page = await mount(<FavoritesPage params={Promise.resolve({ locale })} />);
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  expect(page.text()).toContain('Nile View Hotel');
}

describe('a saved card whose detail page cannot render', () => {
  it('is not a link in English', async () => {
    await render('en');

    expect(page!.container.querySelector('a[href="/en/hotels/hotel-1"]')).toBeNull();
    expect(page!.text()).toContain('Not available right now');
  });

  it('is not a link in Arabic and says so in Arabic', async () => {
    await render('ar');

    expect(page!.container.querySelector('a[href="/ar/hotels/hotel-1"]')).toBeNull();
    expect(page!.text()).toContain('غير متاح حالياً');
  });

  it('leaves the card that can render as a link', async () => {
    await render('en');

    expect(page!.container.querySelector('a[href="/en/hotels/hotel-2"]')).not.toBeNull();
    // One card is unavailable, the other is not: the notice appears once.
    expect(page!.text().split('Not available right now')).toHaveLength(2);
  });

  it('still removes the item from favorites', async () => {
    await render('en');

    const buttons = page!.container.querySelectorAll('button[aria-label]');
    expect(buttons.length).toBe(2);
    await act(async () => { (buttons[0] as HTMLButtonElement).click(); });
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });

    expect(deleted).toEqual([{ itemId: 'hotel-1', itemType: 'hotel' }]);
    expect(page!.text()).not.toContain('Nile View Hotel');
    expect(page!.text()).toContain('Red Sea Resort');
  });
});
