// @vitest-environment jsdom
//
// /bookings used to swallow the 401 in an empty catch and tell a signed-out
// visitor "No Bookings Yet — start your journey". A 401 is now its own state,
// a failed request is its own state, and only a real empty 200 says "no
// bookings yet".
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mount, type Mounted } from '../../../../tests/render';

const mocks = vi.hoisted(() => ({ params: { locale: 'en' } }));

vi.mock('next/navigation', () => ({ useParams: () => mocks.params }));

import BookingsPage from './page';

function jsonResponse(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as unknown as Response;
}

let page: Mounted | null = null;

beforeEach(() => { mocks.params.locale = 'en'; });

afterEach(() => {
  page?.unmount();
  page = null;
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('bookings', () => {
  it('shows a sign-in gate on 401 and never claims there are no bookings', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(jsonResponse({ error: 'Unauthorized' }, 401))));

    page = await mount(<BookingsPage />, () => document.body.textContent!.includes('Sign in to continue'));

    expect(page.text()).toContain('Sign in to continue');
    expect(page.text()).not.toContain('No Bookings Yet');
    expect(page.container.querySelector('a')?.getAttribute('href'))
      .toBe('/en/auth/signin?callbackUrl=%2Fen%2Fbookings');
  });

  it('still says "No Bookings Yet" for a signed-in user with a real, empty 200', async () => {
    vi.stubGlobal('fetch', vi.fn(() =>
      Promise.resolve(jsonResponse({ bookings: [], pagination: { page: 1, limit: 10, total: 0, totalPages: 0 } }))));

    page = await mount(<BookingsPage />, () => document.body.textContent!.includes('No Bookings Yet'));

    expect(page.text()).toContain('No Bookings Yet');
    expect(page.text()).not.toContain('Sign in to continue');
  });

  it('reports a failed request as a failure, not as an empty account', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(jsonResponse({ error: 'boom' }, 500))));

    page = await mount(<BookingsPage />, () => document.body.textContent!.includes('This page did not load'));

    expect(page.text()).toContain('This page did not load');
    expect(page.text()).not.toContain('No Bookings Yet');
    expect(page.container.querySelector('button')?.textContent).toBe('Try Again');
  });

  it('lists a booking with a locale-formatted date, translated status and item type', async () => {
    mocks.params.locale = 'ar';
    vi.stubGlobal('fetch', vi.fn(() =>
      Promise.resolve(jsonResponse({
        bookings: [{
          id: 'b1',
          itemType: 'hotel',
          itemName: 'فندق النيل',
          startDate: '2026-03-04T12:00:00.000Z',
          totalPrice: 120,
          currency: 'USD',
          status: 'confirmed',
        }],
        pagination: { page: 1, limit: 10, total: 1, totalPages: 1 },
      }))));

    page = await mount(<BookingsPage />, () => document.body.textContent!.includes('فندق النيل'));

    const text = page.text();
    expect(text).toContain('تم الدفع · لم يتأكد حجز');
    expect(text).toContain('فندق');

    const arabicDate = new Intl.DateTimeFormat('ar', { year: 'numeric', month: 'short', day: 'numeric' })
      .format(new Date('2026-03-04T12:00:00.000Z'));
    expect(text).toContain(arabicDate);
    expect(text).not.toContain('Mar 4, 2026');
    expect(text).not.toContain('No Bookings Yet');
  });
});
