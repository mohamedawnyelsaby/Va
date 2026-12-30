// @vitest-environment jsdom
//
// FE-14: the search page wrote the URL with window.history.pushState, behind the
// router's back. Next's own state never learned about it, so Back returned to
// the previous address without re-running the search, and a reload lost the
// query the address bar was showing.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Suspense, act } from 'react';
import { mount, type Mounted } from '../../../../tests/render';

const m = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn() }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: m.replace, push: m.push }),
  useParams: () => ({ locale: 'en' }),
  useSearchParams: () => new URLSearchParams(''),
}));

import SearchPage from './page';

let page: Mounted | null = null;

beforeEach(() => {
  m.replace.mockReset();
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(Response.json({ hotels: [], cities: [] }))));
});

afterEach(() => {
  page?.unmount();
  page = null;
  vi.unstubAllGlobals();
});

describe('a search', () => {
  it('updates through the router so Back and reload agree', async () => {
    const pushState = vi.spyOn(window.history, 'pushState');

    page = await mount(
      <Suspense fallback={<span>loading</span>}>
        <SearchPage />
      </Suspense>
    );

    const input = page.container.querySelector('input') as HTMLInputElement;
    const setValue = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
    await act(async () => {
      setValue?.call(input, 'A&B hotel');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      page!.container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    expect(m.replace).toHaveBeenCalledWith('/en/search?q=A%26B%20hotel', { scroll: false });
    expect(pushState).not.toHaveBeenCalled();
  });
});
