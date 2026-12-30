// @vitest-environment jsdom
//
// FE-18: the checkout page could render a blank screen.
//
// `if (!booking || !hotel) return null` sat after the loading and error states,
// so any path that finished loading without both objects - a response the page
// could not use, a hotel that vanished between the catalogue check and the
// fetch - left an empty document with no heading and no way out.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Suspense } from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { mount, type Mounted } from '../../../../tests/render';

const m = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn() }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: m.replace, push: m.push }),
  useParams: () => ({ locale: 'en' }),
  useSearchParams: () => new URLSearchParams('itemId=h1&checkIn=2026-05-01&checkOut=2026-05-03'),
}));
vi.mock('next-auth/react', () => ({ useSession: () => ({ status: 'authenticated' }) }));

import BookingPage from './page';

let page: Mounted | null = null;

beforeEach(() => {
  m.push.mockReset();
});

afterEach(() => {
  page?.unmount();
  page = null;
  vi.unstubAllGlobals();
});

describe('the checkout page with no booking to show', () => {
  it('renders an error card instead of nothing', async () => {
    // The catalogue answers, the hotel does not: a real path to no booking.
    vi.stubGlobal('fetch', vi.fn((url: string) => {
      if (String(url).startsWith('/api/hotels?limit=1')) {
        return Promise.resolve(Response.json({ hotels: [], pagination: { limit: 12, total: 0 } }));
      }
      return Promise.resolve(new Response('{}', { status: 404 }));
    }));

    page = await mount(
      <Suspense fallback={<span>loading</span>}>
        <BookingPage />
      </Suspense>
    );

    await vi.waitFor(() => {
      expect(page!.container.textContent ?? '').not.toContain('loading');
    });

    const text = page!.container.textContent ?? '';
    // The page never renders an empty container.
    expect(page!.container.children.length).toBeGreaterThan(0);
    expect(text.length).toBeGreaterThan(0);
    // It says what happened, and offers a way back.
    expect(text).toMatch(/Booking Error/i);
    expect(text).toMatch(/Back to (My Bookings|Hotels)/i);
  });

  it('has no path that renders nothing', () => {
    // The defect was a literal `return null` after the loading and error
    // states: any path that finished without both objects rendered an empty
    // document. The fix replaces it with the error card, and this is what stops
    // it coming back.
    const source = readFileSync(join(process.cwd(), 'src/app/[locale]/booking/page.tsx'), 'utf8');
    expect(source).not.toMatch(/if \(!booking \|\| !hotel\) \{ return null; \}/);
    expect(source).toContain('{w.missing}');
    expect(source).toContain('backToBookings');
  });
});
