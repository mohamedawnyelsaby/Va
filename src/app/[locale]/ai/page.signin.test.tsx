// @vitest-environment jsdom
//
// /api/ai/travel spends the owner's provider key, so it now needs a signed-in
// account. The chat page had no case for that answer: a 401 fell through to the
// generic catch and the traveller read "Something went wrong. Please try again."
// with nothing to press. A 401 now says what is needed and links to the sign-in
// page that already exists.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Suspense } from 'react';
import { mount, type Mounted } from '../../../../tests/render';

import AIPage from './page';

let page: Mounted | null = null;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const render = (locale: string, waitFor: string) =>
  mount(
    <Suspense fallback={<span>loading</span>}>
      <AIPage params={Promise.resolve({ locale })} />
    </Suspense>,
    () => (document.body.textContent ?? '').includes(waitFor)
  );

const linkLabelled = (label: string) =>
  Array.from(page?.container.querySelectorAll('a') ?? []).find((a) => (a.textContent ?? '').includes(label)) ?? null;

beforeEach(() => {
  // jsdom does not implement scrolling, and the page scrolls its message list.
  Object.defineProperty(Element.prototype, 'scrollTo', { value: () => {}, writable: true, configurable: true });
  window.sessionStorage.clear();
  // The page starts a chat from ?q= on first load, which is the path a visitor
  // arrives on from the home page search box.
  window.history.replaceState({}, '', '/en/ai?q=where%20should%20I%20go');
});

afterEach(() => {
  page?.unmount();
  page = null;
  window.sessionStorage.clear();
  window.history.replaceState({}, '', '/');
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('the chat when the route needs a signed-in account', () => {
  it('says what is needed and links to the sign-in page instead of "Something went wrong"', async () => {
    const fetchMock = vi.fn(async () =>
      json({ success: false, error: 'sign_in_required', message: 'Sign in with Pi to use the travel assistant.' }, 401)
    );
    vi.stubGlobal('fetch', fetchMock);

    page = await render('en', 'Sign in with Pi to use the travel assistant.');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(page.text()).not.toContain('Something went wrong');
    expect(linkLabelled('Sign in')?.getAttribute('href')).toBe('/en/auth/signin');
  });

  it('does not offer "Try again" on a 401, because retrying cannot sign anyone in', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ success: false, error: 'sign_in_required' }, 401)));

    page = await render('en', 'Sign in with Pi to use the travel assistant.');

    expect(page.text()).not.toContain('Try again');
  });

  it('answers in Arabic on the Arabic page and keeps the sign-in link in the locale', async () => {
    window.history.replaceState({}, '', '/ar/ai?q=%D8%A3%D9%8A%D9%86%20%D8%A3%D8%B3%D8%A7%D9%81%D8%B1');
    vi.stubGlobal('fetch', vi.fn(async () => json({ success: false, error: 'sign_in_required' }, 401)));

    page = await render('ar', 'سجّل الدخول عبر Pi لاستخدام مساعد السفر.');

    expect(linkLabelled('تسجيل الدخول')?.getAttribute('href')).toBe('/ar/auth/signin');
  });

  it('still reports a real failure as a failure, with its retry button', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ error: 'AI error' }, 500)));

    page = await render('en', 'Something went wrong. Please try again.');

    expect(linkLabelled('Sign in')).toBeNull();
    expect(page.text()).toContain('Try again');
  });
});
