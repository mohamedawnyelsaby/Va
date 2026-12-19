// @vitest-environment jsdom
//
// THE JOURNEY: one chat reply in, a plan on screen out.
//
// The chat and the planner were wired to two different shapes. The assistant's
// prompt asks the model for {message, brief, grounded, unknown}; the route kept
// declaring and forwarding the old hotel-assistant shape (searchParams), so the
// brief never left the route. The chat page then looked for
// data.searchParams.destination, found nothing, and rendered no link to the
// planner at all — the only way from a conversation to a plan was for the
// traveller to retype the whole trip by hand.
//
// These tests walk the real path: a message is typed into the chat, the reply
// comes back, the link it offers is followed, and the plan is built from the
// brief the chat carried. On the old code the first one fails with
// "the chat reply offers no way to the plan".
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Suspense, act } from 'react';
import { mount, type Mounted } from '../../../../tests/render';

const mocks = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: mocks.push, replace: mocks.replace, prefetch: vi.fn() }),
  useParams: () => ({ locale: 'en' }),
  usePathname: () => '/',
}));

vi.mock('next/link', () => ({
  __esModule: true,
  default: ({ href, children, ...rest }: { href: string; children?: React.ReactNode } & React.AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={href} {...rest}>{children}</a>
  ),
}));

import AIPage from '../ai/page';
import PlanPage from './page';
import type { PlanDocument } from '@/lib/plan/schema';

/** What the chat returns for "three days in Istanbul from 20 to 22 December". */
const chatReply = (brief: unknown) => ({
  success: true,
  message: 'Three days in Istanbul it is. The weather will be cool, so pack a jacket.',
  action: 'chat',
  brief,
  hotels: [],
  history: [],
});

const plan: PlanDocument = {
  title: 'Three days in Istanbul',
  summary: 'Old streets, ferries and one long breakfast.',
  brief: {
    destination: 'Istanbul',
    startDate: '2026-12-20',
    endDate: '2026-12-22',
    travellers: 2,
    budget: null,
    pace: 'balanced',
    interests: [],
  },
  days: [
    {
      dayNumber: 1,
      date: '2026-12-20',
      area: 'Sultanahmet',
      theme: 'the old city',
      items: [
        {
          id: 'item-1',
          kind: 'see',
          title: 'Hagia Sophia',
          timeOfDay: 'morning',
          durationMin: 90,
          cost: { amount: 25, unit: 'Pi' },
          note: 'Go early.',
        },
      ],
    },
  ],
  checks: ['Confirm opening hours with the venue.'],
  promptVersion: 'plan-v1',
} as unknown as PlanDocument;

let page: Mounted | null = null;
let replyBrief: unknown = null;
let generateBody: { brief?: Record<string, unknown> } | null = null;

const jsonFetch = () =>
  vi.fn((url: string, init?: RequestInit) => {
    const target = String(url);
    if (target.startsWith('/api/ai/travel')) {
      return Promise.resolve(Response.json(chatReply(replyBrief)));
    }
    if (target.startsWith('/api/plan/status')) {
      return Promise.resolve(Response.json({ available: true, signedIn: false, used: 0, limit: 5, resetAt: null }));
    }
    if (target.startsWith('/api/plan/generate')) {
      generateBody = JSON.parse(String(init?.body ?? '{}'));
      return Promise.resolve(Response.json({ plan, removed: [] }));
    }
    return Promise.resolve(Response.json({ trips: [] }));
  });

const renderChat = (locale = 'en') =>
  mount(
    <Suspense fallback={<span>loading</span>}>
      <AIPage params={Promise.resolve({ locale })} />
    </Suspense>
  );

const renderPlanner = () =>
  mount(
    <Suspense fallback={<span>loading</span>}>
      <PlanPage params={Promise.resolve({ locale: 'en' })} />
    </Suspense>
  );

/** Type into the composer and press Enter, the way a traveller sends a message. */
async function say(chat: Mounted, text: string) {
  const field = chat.container.querySelector('textarea');
  if (!field) {throw new Error('the chat has no composer');}
  const setValue = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value')?.set;
  await act(async () => {
    setValue?.call(field, text);
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await act(async () => {
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  });
}

const links = (from: Mounted) =>
  Array.from(from.container.querySelectorAll('a')) as HTMLAnchorElement[];

const planLink = (from: Mounted) => links(from).find((a) => (a.getAttribute('href') ?? '').includes('/plan?')) ?? null;

beforeEach(() => {
  mocks.push.mockReset();
  mocks.replace.mockReset();
  // jsdom has no layout, so neither page can scroll to its newest message.
  Element.prototype.scrollTo = () => {};
  window.scrollTo = () => {};
  process.env.NEXT_PUBLIC_PI_RATES = JSON.stringify({ USD: 3.1416, EUR: 3.4, EGP: 0.06 });
  replyBrief = null;
  generateBody = null;
  window.sessionStorage.clear();
  window.history.replaceState({}, '', '/en/ai');
  vi.stubGlobal('fetch', jsonFetch());
});

afterEach(() => {
  page?.unmount();
  page = null;
  window.sessionStorage.clear();
  window.history.replaceState({}, '', '/');
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('from a chat reply to a plan on screen', () => {
  it('offers the plan the chat understood, and builds it', async () => {
    replyBrief = {
      destination: 'Istanbul',
      startDate: '2026-12-20',
      endDate: '2026-12-22',
      adults: 2,
      budget: { amount: 600, currency: 'USD' },
    };

    page = await renderChat();
    await say(page, 'Plan three days in Istanbul from 20 to 22 December');
    await vi.waitFor(() => expect(page?.text()).toContain('Three days in Istanbul it is'));

    const link = planLink(page);
    if (!link) {throw new Error('the chat reply offers no way to the plan');}

    // The brief the chat carried is the brief the planner is opened with.
    const href = link.getAttribute('href') ?? '';
    const query = new URLSearchParams(href.split('?')[1] ?? '');
    expect(query.get('destination')).toBe('Istanbul');
    expect(query.get('start')).toBe('2026-12-20');
    expect(query.get('end')).toBe('2026-12-22');
    expect(query.get('travellers')).toBe('2');

    // The label names the action, not a duration the model never agreed to.
    const label = (link.textContent ?? '').replace(/\s+/g, ' ').trim();
    expect(label).toContain('Plan this trip');
    expect(label).not.toMatch(/5-day|٥ أيام|5 days/);

    // Follow it: the planner opens with the trip already filled in, and builds.
    page.unmount();
    window.history.replaceState({}, '', href);
    page = await renderPlanner();

    const destinationField = page.container.querySelector('input') as HTMLInputElement | null;
    await vi.waitFor(() => expect(destinationField?.value).toBe('Istanbul'));
    expect((page.container.querySelectorAll('input[type="date"]')[0] as HTMLInputElement).value).toBe('2026-12-20');
    expect((page.container.querySelectorAll('input[type="date"]')[1] as HTMLInputElement).value).toBe('2026-12-22');

    const build = Array.from(page.container.querySelectorAll('button')).find((b) => (b.textContent ?? '').includes('Build my plan'));
    expect(build, 'no button to build the plan').toBeTruthy();
    await act(async () => { (build as HTMLButtonElement).click(); });

    await vi.waitFor(() => expect(page?.text()).toContain('Three days in Istanbul'));
    expect(page?.text()).toContain('Hagia Sophia');
    // And it asked for exactly the dates the chat understood, not invented ones.
    expect(generateBody?.brief?.startDate).toBe('2026-12-20');
    expect(generateBody?.brief?.endDate).toBe('2026-12-22');
    expect(generateBody?.brief?.destination).toBe('Istanbul');
  });

  it('offers no plan when the brief has no dates, rather than inventing them', async () => {
    replyBrief = { destination: 'Istanbul', startDate: null, endDate: null, adults: null, budget: null };

    page = await renderChat();
    await say(page, 'I want to go to Istanbul at some point');
    await vi.waitFor(() => expect(page?.text()).toContain('Three days in Istanbul it is'));

    // A plan needs dates the traveller chose. With none, there is no link to a
    // plan page that would have to guess them.
    expect(planLink(page)).toBeNull();
  });

  it('labels the link in Arabic with no duration in it', async () => {
    replyBrief = { destination: 'إسطنبول', startDate: '2026-12-20', endDate: '2026-12-22', adults: 1, budget: null };

    page = await renderChat('ar');
    await say(page, 'خطط لي رحلة إلى إسطنبول من ٢٠ إلى ٢٢ ديسمبر');
    await vi.waitFor(() => expect(page?.text()).toContain('Three days in Istanbul it is'));

    const link = planLink(page);
    if (!link) {throw new Error('the chat reply offers no way to the plan');}
    const label = (link.textContent ?? '').replace(/\s+/g, ' ').trim();
    expect(label).toContain('خطّط الرحلة');
    expect(label).not.toMatch(/٥ أيام|5 أيام/);
  });
});
