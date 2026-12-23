// @vitest-environment jsdom
//
// Row 11a/11b. Search pushed the URL with history.pushState AND called doSearch
// itself. Next 15 patches pushState, so useSearchParams updates, the [query]
// effect re-runs and calls doSearch a second time: one submit, two /api/search
// requests. The test below drives exactly that sequence — the URL changes, the
// page re-renders with the new query, the effect fires — and asserts a single
// request.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { mount, type Mounted } from '../../../../tests/render';

const mocks = vi.hoisted(() => ({ params: { locale: 'en' } }));

// useSearchParams reads the live URL, the way Next's patched pushState leaves it.
vi.mock('next/navigation', () => ({
  useParams: () => mocks.params,
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

import SearchPage from './page';

function jsonResponse(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response;
}

let page: Mounted | null = null;
let calls: string[] = [];

beforeEach(() => {
  calls = [];
  mocks.params.locale = 'en';
  window.history.replaceState({}, '', '/en/search?q=paris');
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    calls.push(String(url));
    return jsonResponse({ hotels: [], cities: [] });
  }));
});

afterEach(() => {
  page?.unmount();
  page = null;
  vi.unstubAllGlobals();
});

const searchCalls = () => calls.filter((u) => u.includes('/api/search'));

describe('search sends one request per submit', () => {
  it('does not double the request when the URL change re-runs the effect', async () => {
    page = await mount(<SearchPage />);
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });

    // The first render searches for the query already in the URL: one request.
    expect(searchCalls()).toHaveLength(1);
    expect(searchCalls()[0]).toContain('q=paris');

    const input = page.container.querySelector('input') as HTMLInputElement;
    expect(input, 'the search box').not.toBeNull();
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    await act(async () => {
      setValue.call(input, 'rome');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });

    const form = page.container.querySelector('form') as HTMLFormElement;
    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });

    // pushState moved the URL; a re-render now reads q=rome and the [query]
    // effect runs. Before the fix that produced a second identical request.
    expect(window.location.search).toBe('?q=rome');
    const rome = searchCalls().filter((u) => u.includes('q=rome'));
    expect(rome).toHaveLength(1);
    expect(searchCalls()).toHaveLength(2); // paris once, rome once
  });

  it('a second submit of the same query does not search again', async () => {
    page = await mount(<SearchPage />);
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    const before = searchCalls().length;

    const form = page.container.querySelector('form') as HTMLFormElement;
    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });

    expect(searchCalls()).toHaveLength(before);
  });
});
