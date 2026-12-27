// @vitest-environment jsdom
//
// F13. A failed list request used to fall into `catch { setItems([]) }`, so a
// network error or a 5xx on load rendered the same "No saved places yet"
// screen as a genuinely empty account — a false statement about the user's own
// data. A failed load is now its own error state (the shared LoadError the
// other account pages use) with a retry that re-fetches, and only a real,
// empty 200 renders the empty state.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { mount, type Mounted } from '../../../../tests/render';

vi.mock('next-auth/react', () => ({ useSession: () => ({ status: 'authenticated' }) }));
vi.mock('next/navigation', () => ({ useParams: () => ({ locale: 'en' }) }));

import FavoritesPage from './page';
import { translations } from '@/lib/i18n/translations';

const EMPTY_COPY = translations.en.favorites.emptyTitle;
const ERROR_TITLE = translations.en.account.loadErrorTitle;
const ERROR_DESC = translations.en.account.loadErrorDesc;
const RETRY = translations.en.account.retry;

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

async function settle() {
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
}

afterEach(() => {
  page?.unmount();
  page = null;
  vi.unstubAllGlobals();
});

describe('favorites shows a failed load as an error, not as an empty list', () => {
  beforeEach(() => {
    page = null;
  });

  it('a 500 on load renders the error state and not the empty-state copy', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ error: 'boom' }, 500)));

    page = await mount(<FavoritesPage params={Promise.resolve({ locale: 'en' })} />);
    await settle();

    const text = page.text();
    expect(text).toContain(ERROR_TITLE);
    expect(text).toContain(ERROR_DESC);
    expect(text).toContain(RETRY);
    expect(text).not.toContain(EMPTY_COPY);
    expect(page.container.querySelector('[role="alert"]')).not.toBeNull();
  });

  it('a network error on load renders the error state too', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline'); }));

    page = await mount(<FavoritesPage params={Promise.resolve({ locale: 'en' })} />);
    await settle();

    const text = page.text();
    expect(text).toContain(ERROR_TITLE);
    expect(text).not.toContain(EMPTY_COPY);
  });

  it('a non-JSON failure body renders the error state, not an empty list', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: false,
      status: 502,
      json: async () => { throw new Error('not json'); },
    } as unknown as Response)));

    page = await mount(<FavoritesPage params={Promise.resolve({ locale: 'en' })} />);
    await settle();

    const text = page.text();
    expect(text).toContain(ERROR_TITLE);
    expect(text).not.toContain(EMPTY_COPY);
  });

  it('a genuinely empty 200 still renders the empty state', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ favorites: [], pagination: { total: 0 } })));

    page = await mount(<FavoritesPage params={Promise.resolve({ locale: 'en' })} />);
    await settle();

    const text = page.text();
    expect(text).toContain(EMPTY_COPY);
    expect(text).not.toContain(ERROR_TITLE);
    expect(page.container.querySelector('[role="alert"]')).toBeNull();
  });

  it('the retry button re-fetches and recovers the list', async () => {
    let calls = 0;
    vi.stubGlobal('fetch', vi.fn(async () => {
      calls += 1;
      if (calls === 1) {return jsonResponse({ error: 'boom' }, 500);}
      return jsonResponse({ favorites: [FAVOURITE] });
    }));

    page = await mount(<FavoritesPage params={Promise.resolve({ locale: 'en' })} />);
    await settle();
    expect(page.text()).toContain(ERROR_TITLE);
    expect(calls).toBe(1);

    const retry = page.container.querySelector('[role="alert"] button') as HTMLButtonElement | null;
    expect(retry, 'the retry button').not.toBeNull();
    expect(retry!.textContent).toContain(RETRY);

    await act(async () => { retry!.click(); });
    await settle();

    expect(calls).toBe(2);
    expect(page.text()).toContain('Nile View Hotel');
    expect(page.text()).not.toContain(ERROR_TITLE);
  });

  it('an Arabic locale gets the Arabic error copy, not the English one', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ error: 'boom' }, 500)));

    page = await mount(<FavoritesPage params={Promise.resolve({ locale: 'ar' })} />);
    await settle();

    const text = page.text();
    expect(text).toContain(translations.ar.account.loadErrorTitle);
    expect(text).toContain(translations.ar.account.retry);
    expect(text).not.toContain(translations.ar.favorites.emptyTitle);
    expect(text).not.toContain(ERROR_TITLE);
  });
});
