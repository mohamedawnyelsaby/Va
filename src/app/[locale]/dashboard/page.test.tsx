// @vitest-environment jsdom
//
// The dashboard used to render for everyone: a signed-out visitor saw
// "Welcome, Traveler" over three stat cards at zero, because the page never
// looked at the session and the failed fetches fell through to `?? 0`.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';
import { mount, type Mounted } from '../../../../tests/render';

const mocks = vi.hoisted(() => ({
  useSession: vi.fn(),
  params: { locale: 'en' },
}));

vi.mock('next-auth/react', () => ({
  useSession: mocks.useSession,
  signOut: vi.fn(),
}));

vi.mock('next/navigation', () => ({ useParams: () => mocks.params }));

import DashboardPage from './page';

function jsonResponse(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response;
}

const signedOut = () => mocks.useSession.mockReturnValue({ data: null, status: 'unauthenticated' });
const signedIn = (name = 'Mona') =>
  mocks.useSession.mockReturnValue({ data: { user: { name } }, status: 'authenticated' });

let page: Mounted | null = null;

beforeEach(() => {
  mocks.params.locale = 'en';
  signedOut();
});

afterEach(() => {
  page?.unmount();
  page = null;
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('dashboard', () => {
  it('asks a signed-out visitor to sign in instead of greeting a "Traveler" with zero stats', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    page = await mount(<DashboardPage />, () => document.body.textContent!.includes('Sign in'));

    const text = page.text();
    expect(text).toContain('Sign in to continue');
    expect(page.container.querySelector('a')?.getAttribute('href'))
      .toBe('/en/auth/signin?callbackUrl=%2Fen%2Fdashboard');
    // The two things a signed-out visitor used to be shown.
    expect(text).not.toContain('Welcome, Traveler');
    expect(text).not.toContain('Total Bookings');
    // There is nothing to fetch without a session.
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('treats a 401 from the API as "sign in", not as an account with zero bookings', async () => {
    signedIn();
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(jsonResponse({ error: 'Unauthorized' }, 401))));

    page = await mount(<DashboardPage />, () => document.body.textContent!.includes('Sign in to continue'));

    expect(page.text()).toContain('Sign in to continue');
    expect(page.text()).not.toContain('Total Bookings');
  });

  it('shows a signed-in user their own counts, real booking dates and translated status', async () => {
    signedIn();
    vi.stubGlobal('fetch', vi.fn((url: string) =>
      Promise.resolve(
        url === '/api/user'
          ? jsonResponse({ name: 'Mona', _count: { bookings: 3, reviews: 1, favorites: 2 } })
          : jsonResponse({
              bookings: [{
                id: 'b1',
                itemName: 'Nile View Hotel',
                startDate: '2026-03-04T12:00:00.000Z',
                totalPrice: 120,
                currency: 'USD',
                status: 'confirmed',
              }],
            }),
      )));

    page = await mount(<DashboardPage />, () => document.body.textContent!.includes('Nile View Hotel'));

    const text = page.text();
    expect(text).toContain('Welcome, Mona');
    expect(text).toContain('Total Bookings');
    expect(text).toContain('3');
    expect(text).toContain('Payment complete · no reservation confirmed');

    const expected = new Intl.DateTimeFormat('en', { year: 'numeric', month: 'short', day: 'numeric' })
      .format(new Date('2026-03-04T12:00:00.000Z'));
    expect(text).toContain(expected);
    expect(text).not.toContain('Sign in to continue');
  });

  it('says the request failed (and offers a retry) instead of showing zeros', async () => {
    signedIn();
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(jsonResponse({ error: 'boom' }, 500))));

    page = await mount(<DashboardPage />, () => document.body.textContent!.includes('This page did not load'));

    expect(page.text()).toContain('This page did not load');
    expect(page.container.querySelector('button')?.textContent).toBe('Try Again');
    expect(page.text()).not.toContain('Total Bookings');
  });

  // The Arabic "View all" copy carried a left-arrow character, and the link
  // also renders an ArrowRight icon: Arabic showed two arrows side by side.
  describe('the "View all" link', () => {
    const ARROW_GLYPHS = /[\u2190-\u21FF\u27A1\u2B05\u2B95\u27F5\u27F6]/;

    const renderAt = async (locale: string) => {
      mocks.params.locale = locale;
      signedIn('Mona');
      vi.stubGlobal('fetch', vi.fn((url: string) =>
        Promise.resolve(
          url === '/api/user'
            ? jsonResponse({ name: 'Mona', _count: { bookings: 1, reviews: 0, favorites: 0 } })
            : jsonResponse({ bookings: [] }),
        )));
      page = await mount(<DashboardPage />, () =>
        document.body.textContent!.includes(locale === 'ar' ? 'عرض الكل' : 'View All'));
      return Array.from(page.container.querySelectorAll('a'))
        .find((a) => a.getAttribute('href') === `/${locale}/bookings`) ?? null;
    };

    it('draws one arrow in English, from the icon and not from the copy', async () => {
      const link = await renderAt('en');
      expect(link).not.toBeNull();
      expect((link!.textContent ?? '').trim()).not.toMatch(ARROW_GLYPHS);
      expect(link!.querySelectorAll('svg')).toHaveLength(1);
    });

    it('draws one arrow in Arabic too, instead of an arrow character plus the icon', async () => {
      const link = await renderAt('ar');
      expect(link).not.toBeNull();
      expect((link!.textContent ?? '').trim()).not.toMatch(ARROW_GLYPHS);
      expect(link!.querySelectorAll('svg')).toHaveLength(1);
    });

    it('points the one arrow forward in Arabic by mirroring it under RTL', async () => {
      const link = await renderAt('ar');
      const icon = link!.querySelector('svg');
      expect(icon?.getAttribute('class') ?? '').toContain('vg-arrow');
      // The mirror is a CSS rule on the document direction, so the icon needs no
      // per-page direction logic; jsdom does not apply globals.css, so the rule
      // itself is what this checks.
      const css = readFileSync(path.join(process.cwd(), 'src/app/globals.css'), 'utf8');
      expect(css).toContain('[dir="rtl"] .vg-arrow{transform:scaleX(-1)}');
    });
  });

  it('speaks the visitor\'s language: Arabic copy and Arabic dates, never en-US', async () => {
    mocks.params.locale = 'ar';
    signedIn('منى');
    vi.stubGlobal('fetch', vi.fn((url: string) =>
      Promise.resolve(
        url === '/api/user'
          ? jsonResponse({ name: 'منى', _count: { bookings: 1, reviews: 0, favorites: 0 } })
          : jsonResponse({
              bookings: [{
                id: 'b1',
                itemName: 'فندق النيل',
                startDate: '2026-03-04T12:00:00.000Z',
                totalPrice: 120,
                currency: 'USD',
                status: 'pending',
              }],
            }),
      )));

    page = await mount(<DashboardPage />, () => document.body.textContent!.includes('فندق النيل'));

    const text = page.text();
    expect(text).toContain('إجمالي الحجوزات');
    expect(text).toContain('قيد الانتظار');

    const arabicDate = new Intl.DateTimeFormat('ar', { year: 'numeric', month: 'short', day: 'numeric' })
      .format(new Date('2026-03-04T12:00:00.000Z'));
    expect(text).toContain(arabicDate);
    expect(text).not.toContain('Mar 4, 2026');
  });
});
