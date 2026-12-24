// @vitest-environment jsdom
//
// The suggestion chips are the first thing a visitor can press on this page,
// and each one is sent to the assistant as a question. The hotel catalogue is
// closed (every listing was generated from a template), so a chip asking for
// hotels or a place to stay promises an answer the app cannot give.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Suspense } from 'react';
import { mount, type Mounted } from '../../../../tests/render';

import AIPage from './page';

let page: Mounted | null = null;

// Every chip starts with an emoji, which is what tells it apart from the send
// button and the other controls on the page.
const CHIP = /^\p{Extended_Pictographic}/u;

// Read from the container the mount helper creates: `page` is only assigned
// once the page has settled, so the wait predicate cannot use it.
const chipsIn = (root: ParentNode) =>
  Array.from(root.querySelectorAll('button'))
    .map((b) => (b.textContent ?? '').trim())
    .filter((text) => CHIP.test(text));

const chips = () => chipsIn(page?.container ?? document.body);

const render = (locale: string) =>
  mount(
    <Suspense fallback={<span>loading</span>}>
      <AIPage params={Promise.resolve({ locale })} />
    </Suspense>,
    () => chipsIn(document.body).length > 0
  );

beforeEach(() => {
  // jsdom does not implement scrolling, and the page scrolls its message list.
  Object.defineProperty(Element.prototype, 'scrollTo', { value: () => {}, writable: true, configurable: true });
  window.sessionStorage.clear();
  // No ?q=: the visitor lands on the empty state, which is where the chips are.
  window.history.replaceState({}, '', '/en/ai');
  vi.stubGlobal('fetch', vi.fn());
});

afterEach(() => {
  page?.unmount();
  page = null;
  window.sessionStorage.clear();
  window.history.replaceState({}, '', '/');
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('the suggestion chips', () => {
  it.each([
    ['en', /\b(hotel|hotels|stay|stays|hostel|accommodation|room|rooms)\b/i],
    ['ar', /(فندق|فنادق|إقامة|اقامة|نزل|نُزل|شقة|شقق|غرفة|غرف)/],
  ])('never ask about hotels or a place to stay (%s)', async (locale, banned) => {
    page = await render(locale);
    const list = chips();
    // Same number of chips as before: the copy changed, not the layout.
    expect(list).toHaveLength(4);
    for (const chip of list) {
      expect(chip).not.toMatch(banned);
    }
  });

  it('still offers four questions per language, each with its own idea', async () => {
    page = await render('ar');
    const list = chips();
    expect(list).toHaveLength(4);
    expect(new Set(list).size).toBe(4);
  });
});
