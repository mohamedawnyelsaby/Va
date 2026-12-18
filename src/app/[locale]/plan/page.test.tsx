// @vitest-environment jsdom
//
// DEFECT: the plan view was sticky. A plan built before signing in is rendered
// at /<locale>/plan - the same URL as the brief form - so "All trips" navigated
// to the page it was already on and the plan stayed put, with no way back to the
// form. And a stored draft beat the query string, so searching a new destination
// on the home page and pressing "Plan this trip" reopened the previous plan.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Suspense, act } from 'react';
import { mount, type Mounted } from '../../../../tests/render';

const mocks = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mocks.push, replace: mocks.replace }),
  useParams: () => ({ locale: 'en' }),
}));

import PlanPage from './page';
import type { PlanDocument } from '@/lib/plan/schema';

const DRAFT_KEY = 'va_plan_draft_v1';

const storedPlan = {
  title: 'Five days in Rome',
  summary: 'A calm five days, one neighbourhood at a time.',
  brief: {
    destination: 'Rome',
    startDate: '2026-05-01',
    endDate: '2026-05-05',
    travellers: 2,
    budget: null,
    pace: 'balanced',
    interests: [],
  },
  days: [
    {
      dayNumber: 1,
      date: '2026-05-01',
      area: 'Trastevere',
      theme: 'old streets',
      items: [
        {
          id: 'item-1',
          kind: 'eat',
          title: 'Lunch in Trastevere',
          timeOfDay: 'afternoon',
          durationMin: 60,
          cost: { amount: 40, unit: 'Pi' },
          note: 'Walk in.',
        },
      ],
    },
  ],
  checks: ['Confirm opening hours with the venue.'],
  promptVersion: 'plan-v1',
} as unknown as PlanDocument;

let page: Mounted | null = null;

const render = () =>
  mount(
    <Suspense fallback={<span>loading</span>}>
      <PlanPage params={Promise.resolve({ locale: 'en' })} />
    </Suspense>
  );

const destinationField = () => page?.container.querySelector('input') as HTMLInputElement | null;

const controls = () => Array.from(page?.container.querySelectorAll('button, a') ?? []);
const byLabel = (label: string) => controls().find((el) => (el.textContent ?? '').includes(label)) ?? null;

beforeEach(() => {
  mocks.push.mockReset();
  mocks.replace.mockReset();
  window.sessionStorage.clear();
  window.history.replaceState({}, '', '/en/plan');
  vi.stubGlobal('fetch', vi.fn((url: string) => {
    if (String(url).startsWith('/api/plan/status')) {
      return Promise.resolve(Response.json({ available: true, signedIn: true, used: 0, limit: 5, resetAt: null }));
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

describe('leaving a plan that was built before signing in', () => {
  it('returns to the brief form instead of staying on the plan at the same URL', async () => {
    window.sessionStorage.setItem(DRAFT_KEY, JSON.stringify(storedPlan));

    page = await render();
    await vi.waitFor(() => expect(page?.text()).toContain('Five days in Rome'));

    const allTrips = byLabel('All trips');
    expect(allTrips, 'no way back to the form from the plan').not.toBeNull();

    await act(async () => { (allTrips as HTMLElement).click(); });

    await vi.waitFor(() => expect(page?.text()).toContain('Where to, and when?'));
    expect(page?.text()).not.toContain('Five days in Rome');
    expect(destinationField()).not.toBeNull();
    expect(window.sessionStorage.getItem(DRAFT_KEY)).toBeNull();
  });
});

describe('a destination in the URL', () => {
  it('wins over the plan this tab stored earlier', async () => {
    window.sessionStorage.setItem(DRAFT_KEY, JSON.stringify(storedPlan));
    window.history.replaceState({}, '', '/en/plan?destination=Lisbon&start=2026-06-01&end=2026-06-03&travellers=3');

    page = await render();

    await vi.waitFor(() => expect(destinationField()).not.toBeNull());
    expect(destinationField()?.value).toBe('Lisbon');
    expect(page.text()).not.toContain('Five days in Rome');
    // The stale plan is dropped, so it cannot come back on the next visit.
    expect(window.sessionStorage.getItem(DRAFT_KEY)).toBeNull();
  });

  it('still restores a stored plan when the URL asks for nothing in particular', async () => {
    window.sessionStorage.setItem(DRAFT_KEY, JSON.stringify(storedPlan));

    page = await render();

    await vi.waitFor(() => expect(page?.text()).toContain('Five days in Rome'));
    expect(destinationField()).toBeNull();
  });
});
