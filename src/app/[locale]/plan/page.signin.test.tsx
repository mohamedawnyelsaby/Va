// @vitest-environment jsdom
//
// Building a plan spends the owner's provider key, so POST /api/plan/generate
// now needs a signed-in account, the same rule the chat follows since #19.
//
// The page had no case for that answer. The middleware answers 401 first (the
// path is no longer public) and the route answers 401 as well, and both fell
// through to the generic "the planner sent back something we could not read" —
// a lie about a working planner, with nothing to press. A 401 now says what is
// needed and links to the sign-in page that already exists, in the language of
// the page.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Suspense, act } from 'react';
import { mount, type Mounted } from '../../../../tests/render';

const mocks = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mocks.push, replace: mocks.replace, prefetch: vi.fn() }),
}));

import PlanPage from './page';

let page: Mounted | null = null;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/** Open the planner on the brief in the query string and wait for it to be filled in. */
const openPlanner = async (locale: string): Promise<Mounted> => {
  const mounted = await mount(
    <Suspense fallback={<span>loading</span>}>
      <PlanPage params={Promise.resolve({ locale })} />
    </Suspense>
  );
  page = mounted;
  const field = mounted.container.querySelector('input') as HTMLInputElement | null;
  await vi.waitFor(() => expect(field?.value).toBe('Istanbul'));
  return mounted;
};

const buttonLabelled = (label: string) =>
  Array.from(page?.container.querySelectorAll('button') ?? []).find((b) => (b.textContent ?? '').includes(label)) ?? null;

const linkLabelled = (label: string) =>
  Array.from(page?.container.querySelectorAll('a') ?? []).find((a) => (a.textContent ?? '').includes(label)) ?? null;

const press = async (label: string) => {
  const button = buttonLabelled(label);
  if (!button) {throw new Error(`no button labelled ${label}`);}
  await act(async () => {
    button.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
};

/** The brief arrives in the query string, so the form is filled the way a
 *  traveller arrives from the chat: destination, dates, travellers. */
const arriveAt = (locale: string) =>
  window.history.replaceState(
    {},
    '',
    `/${locale}/plan?destination=Istanbul&start=2026-12-20&end=2026-12-22&travellers=2`
  );

beforeEach(() => {
  mocks.push.mockReset();
  mocks.replace.mockReset();
  window.sessionStorage.clear();
});

afterEach(() => {
  page?.unmount();
  page = null;
  window.sessionStorage.clear();
  window.history.replaceState({}, '', '/');
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const statusFetch = (generate: () => Response) =>
  vi.fn((url: string) => {
    const target = String(url);
    if (target.startsWith('/api/plan/status')) {
      return Promise.resolve(json({ available: true, signedIn: false, used: 0, limit: 5, resetAt: null }));
    }
    if (target.startsWith('/api/plan/generate')) {
      return Promise.resolve(generate());
    }
    return Promise.resolve(json({ trips: [] }));
  });

describe('the planner when the route needs a signed-in account', () => {
  it('says what is needed and links to the sign-in page instead of "we could not read that"', async () => {
    arriveAt('en');
    // The middleware's answer: the path is no longer public, so it refuses
    // before the route runs.
    vi.stubGlobal('fetch', statusFetch(() => json({ error: 'Unauthorized' }, 401)));

    page = await openPlanner('en');
    await press('Build my plan');
    await vi.waitFor(() => expect(page?.text()).toContain('Sign in with Pi to build a plan.'));

    expect(page.text()).not.toContain('could not read');
    expect(linkLabelled('Sign in')?.getAttribute('href')).toBe('/en/auth/signin');
  });

  it('treats the route\'s own 401 the same way', async () => {
    arriveAt('en');
    vi.stubGlobal(
      'fetch',
      statusFetch(() => json({ error: 'sign_in_required', message: 'Sign in with Pi to build a plan.' }, 401))
    );

    page = await openPlanner('en');
    await press('Build my plan');
    await vi.waitFor(() => expect(page?.text()).toContain('Sign in with Pi to build a plan.'));

    expect(linkLabelled('Sign in')?.getAttribute('href')).toBe('/en/auth/signin');
  });

  it('answers in Arabic on the Arabic page and keeps the sign-in link in the locale', async () => {
    arriveAt('ar');
    vi.stubGlobal('fetch', statusFetch(() => json({ error: 'Unauthorized' }, 401)));

    page = await openPlanner('ar');
    await press('ابنِ خطتي');
    await vi.waitFor(() => expect(page?.text()).toContain('سجّل الدخول عبر Pi لبناء خطة.'));

    expect(linkLabelled('تسجيل الدخول')?.getAttribute('href')).toBe('/ar/auth/signin');
  });

  it('still reports a real failure as a failure, with no sign-in link', async () => {
    arriveAt('en');
    vi.stubGlobal('fetch', statusFetch(() => json({ error: 'AI error' }, 500)));

    page = await openPlanner('en');
    await press('Build my plan');
    await vi.waitFor(() => expect(page?.text()).toContain('could not read'));

    expect(linkLabelled('Sign in')).toBeNull();
  });
});
