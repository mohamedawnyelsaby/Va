// @vitest-environment jsdom
//
// Two ways the planner used to invent a trip:
//
// 1. It defaulted the dates to tomorrow and tomorrow+5 whenever the URL carried
//    none, so a visitor who picked nothing got a plan for a week they never
//    chose — and the plan was built from those dates without a word.
// 2. Its 21-day limit was its own copy of the number, separate from the
//    schema's MAX_TRIP_DAYS and from the chat route's.
//
// Now the fields stay empty until the traveller picks the dates, and the limit
// is the one shared constant, checked at both ends of the cap.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Suspense, act } from 'react';
import { mount, type Mounted } from '../../../../tests/render';
import { MAX_TRIP_DAYS, daysBetween } from '@/lib/plan/schema';
import { addDays } from '@/lib/stay';

const mocks = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mocks.push, replace: mocks.replace, prefetch: vi.fn() }),
  useParams: () => ({ locale: 'en' }),
  usePathname: () => '/',
}));

import PlanPage from './page';
import type { PlanDocument } from '@/lib/plan/schema';

const START = '2026-12-20';
const endOf = (days: number) => addDays(START, days - 1);

const plan = {
  title: 'Three days in Istanbul',
  summary: 'Short and calm.',
  brief: { destination: 'Istanbul', startDate: START, endDate: endOf(3), travellers: 2, budget: null, pace: 'balanced', interests: [] },
  days: [{ dayNumber: 1, date: START, items: [{ id: 'item-1', kind: 'see', title: 'Hagia Sophia', timeOfDay: 'morning' }] }],
  checks: ['Confirm opening hours with the venue.'],
  promptVersion: 'plan-v1',
} as unknown as PlanDocument;

let page: Mounted | null = null;
let generateCalls = 0;

const render = () =>
  mount(
    <Suspense fallback={<span>loading</span>}>
      <PlanPage params={Promise.resolve({ locale: 'en' })} />
    </Suspense>
  );

const dateFields = () =>
  Array.from(page?.container.querySelectorAll('input[type="date"]') ?? []) as HTMLInputElement[];

const buildButton = () =>
  (Array.from(page?.container.querySelectorAll('button') ?? []).find((b) => (b.textContent ?? '').includes('Build my plan')) ?? null) as HTMLButtonElement | null;

beforeEach(() => {
  mocks.push.mockReset();
  mocks.replace.mockReset();
  // jsdom has no layout, so the page cannot scroll to the plan it just built.
  Element.prototype.scrollTo = () => {};
  window.scrollTo = () => {};
  generateCalls = 0;
  window.sessionStorage.clear();
  window.history.replaceState({}, '', '/en/plan');
  vi.stubGlobal('fetch', vi.fn((url: string) => {
    const target = String(url);
    if (target.startsWith('/api/plan/status')) {
      return Promise.resolve(Response.json({ available: true, signedIn: false, used: 0, limit: 5, resetAt: null }));
    }
    if (target.startsWith('/api/plan/generate')) {
      generateCalls += 1;
      return Promise.resolve(Response.json({ plan, removed: [] }));
    }
    return Promise.resolve(Response.json({ trips: [] }));
  }));
});

afterEach(() => {
  page?.unmount();
  page = null;
  window.sessionStorage.clear();
  window.history.replaceState({}, '', '/');
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

async function openAndWait() {
  page = await render();
  await vi.waitFor(() => expect(page?.text()).toContain('Where to, and when?'));
  await vi.waitFor(() => expect(buildButton()?.disabled).toBe(false));
}

describe('a visit with no dates', () => {
  it('leaves the fields empty, asks for the dates, and builds nothing', async () => {
    await openAndWait();

    // No invented tomorrow / tomorrow+5.
    expect(dateFields().map((f) => f.value)).toEqual(['', '']);

    // The visitor is told what is missing, before pressing anything.
    expect(page?.text()).toContain('Pick your dates');

    await act(async () => { buildButton()?.click(); });

    expect(generateCalls).toBe(0);
    expect(page?.text()).toContain('Pick your dates');
    expect(page?.text()).not.toContain('Three days in Istanbul');
  });
});

describe('the shared trip length cap on the planner', () => {
  it('builds a trip that is exactly the cap long', async () => {
    const end = endOf(MAX_TRIP_DAYS);
    expect(daysBetween(START, end)).toBe(MAX_TRIP_DAYS);
    window.history.replaceState({}, '', `/en/plan?destination=Istanbul&start=${START}&end=${end}&travellers=2`);

    await openAndWait();
    await act(async () => { buildButton()?.click(); });

    await vi.waitFor(() => expect(generateCalls).toBe(1));
    expect(page?.text()).toContain('Three days in Istanbul');
  });

  it('refuses a trip one day over the cap, without asking the planner', async () => {
    const end = endOf(MAX_TRIP_DAYS + 1);
    expect(daysBetween(START, end)).toBe(MAX_TRIP_DAYS + 1);
    window.history.replaceState({}, '', `/en/plan?destination=Istanbul&start=${START}&end=${end}&travellers=2`);

    await openAndWait();
    await act(async () => { buildButton()?.click(); });

    expect(generateCalls).toBe(0);
    expect(page?.text()).toContain(`Trips can be up to ${MAX_TRIP_DAYS} days. Shorten the trip or split it into two plans.`);
    expect(page?.text()).not.toContain('Three days in Istanbul');
  });
});
