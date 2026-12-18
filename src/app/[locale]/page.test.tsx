// @vitest-environment jsdom
//
// Defect: the call to action beside the destination box opened the AI chat,
// which answered every visitor with "I do not have any destinations or places
// in CONTEXT right now". The Plan tab's form does produce real itineraries, so
// the card's action goes there now. The AI page itself is unchanged and still
// reachable from the navigation.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Suspense, act } from 'react';
import { mount, type Mounted } from '../../../tests/render';

const mocks = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: mocks.push, replace: vi.fn() }) }));

import HomePage from './page';

let page: Mounted | null = null;

const buttons = () => Array.from(page?.container.querySelectorAll('button') ?? []);
const byLabel = (label: string) => buttons().find((button) => (button.textContent ?? '').includes(label)) ?? null;

/** Type into the controlled destination field the way a browser does. */
async function type(text: string) {
  const input = page?.container.querySelector('input') as HTMLInputElement;
  const setValue = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
  await act(async () => {
    setValue?.call(input, text);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

beforeEach(() => {
  mocks.push.mockReset();
  vi.stubGlobal('fetch', vi.fn((url: string) => {
    if (String(url).startsWith('/api/cities')) {
      return Promise.resolve(Response.json({ cities: [], pagination: { total: 0 } }));
    }
    return Promise.resolve(Response.json({ hotels: [], pagination: { total: 0, limit: 0 } }));
  }));
});

afterEach(() => {
  page?.unmount();
  page = null;
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('the home page call to action', () => {
  it('opens the plan form with the destination and party the visitor typed', async () => {
    page = await mount(
      <Suspense fallback={<span>loading</span>}>
        <HomePage params={Promise.resolve({ locale: 'en' })} />
      </Suspense>,
      () => (document.body.textContent ?? '').includes('Plan this trip')
    );

    await type('Lisbon');
    const cta = byLabel('Plan this trip');
    expect(cta, 'no call to action beside the destination box').not.toBeNull();

    await act(async () => { cta!.click(); });

    expect(mocks.push).toHaveBeenCalledWith('/en/plan?destination=Lisbon&travellers=2');
  });

  it('does not send the visitor to the assistant, which cannot plan a trip', async () => {
    page = await mount(
      <Suspense fallback={<span>loading</span>}>
        <HomePage params={Promise.resolve({ locale: 'en' })} />
      </Suspense>,
      () => (document.body.textContent ?? '').includes('Plan this trip')
    );

    // The label that opened the assistant is gone from the card: a button that
    // says "Search with AI" and opens a form would be its own defect.
    expect(page.text()).not.toContain('Search with AI');

    for (const button of buttons()) {
      await act(async () => { button.click(); });
    }
    for (const call of mocks.push.mock.calls) {
      expect(String(call[0])).not.toContain('/ai');
    }
  });

  it('asks the planner, not the catalogue, when the visitor presses Enter', async () => {
    page = await mount(
      <Suspense fallback={<span>loading</span>}>
        <HomePage params={Promise.resolve({ locale: 'en' })} />
      </Suspense>,
      () => (document.body.textContent ?? '').includes('Plan this trip')
    );

    const input = page.container.querySelector('input') as HTMLInputElement;
    await act(async () => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });

    expect(mocks.push).toHaveBeenCalledWith('/en/plan?travellers=2');
  });
});
