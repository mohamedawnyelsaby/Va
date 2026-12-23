// @vitest-environment jsdom
//
// Row 10. The remove handler awaited fetch('/api/favorites', {method:'DELETE'})
// and then filtered the card out of the list without ever reading res.ok. A 4xx
// or 5xx therefore removed the card from the screen while the favourite was
// still on the server, and nothing told the user. Now a failed request keeps the
// card and says so.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { mount, type Mounted } from '../../../../tests/render';

vi.mock('next-auth/react', () => ({ useSession: () => ({ status: 'authenticated' }) }));
vi.mock('next/navigation', () => ({ useParams: () => ({ locale: 'en' }) }));

import FavoritesPage from './page';

const FAVOURITE = {
  favoriteId: 'fav-1',
  itemId: 'hotel-1',
  itemType: 'hotel',
  name: 'Nile View Hotel',
  city: 'Cairo',
  country: 'Egypt',
};

function jsonResponse(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response;
}

let page: Mounted | null = null;
let deleteStatus = 500;

beforeEach(() => {
  deleteStatus = 500;
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    if (init?.method === 'DELETE') {return jsonResponse({ error: 'nope' }, deleteStatus);}
    return jsonResponse({ favorites: [FAVOURITE] });
  }));
});

afterEach(() => {
  page?.unmount();
  page = null;
  vi.unstubAllGlobals();
});

async function renderWithFavourite() {
  page = await mount(<FavoritesPage params={Promise.resolve({ locale: 'en' })} />);
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  expect(page.text()).toContain('Nile View Hotel');
}

async function clickRemove() {
  const button = page!.container.querySelector('button[aria-label]') as HTMLButtonElement;
  expect(button, 'the remove button').not.toBeNull();
  await act(async () => { button.click(); });
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
}

describe('favorites keeps the card when the delete fails', () => {
  it('a 500 keeps the card and shows the failure', async () => {
    await renderWithFavourite();
    await clickRemove();

    expect(page!.text()).toContain('Nile View Hotel');
    expect(page!.text()).toContain("Couldn't remove that saved place");
    expect(page!.container.querySelector('[role="alert"]')).not.toBeNull();
  });

  it('a 200 removes the card and shows no alert', async () => {
    deleteStatus = 200;
    await renderWithFavourite();
    await clickRemove();

    expect(page!.text()).not.toContain('Nile View Hotel');
    expect(page!.container.querySelector('[role="alert"]')).toBeNull();
  });

  it('a thrown network error keeps the card too', async () => {
    await renderWithFavourite();
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'DELETE') {throw new Error('offline');}
      return jsonResponse({ favorites: [FAVOURITE] });
    }));
    await clickRemove();

    expect(page!.text()).toContain('Nile View Hotel');
    expect(page!.text()).toContain("Couldn't remove that saved place");
  });
});
