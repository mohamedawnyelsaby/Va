// @vitest-environment jsdom
//
// Row 1 of the Phase 1 review: the hotel detail page was hardcoded English, so
// an Arabic visitor read an English page with Arabic only in three ternaries.
// This mounts the real page in Arabic and checks the strings a guest reads,
// including the aria-labels and the props handed to the review components.
//
// Row 9 rides along: the star row is now one named image instead of a run of
// bare ★ characters.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mount, type Mounted } from '../../../../../tests/render';

const mocks = vi.hoisted(() => ({ locale: 'ar' }));

vi.mock('next/navigation', () => ({
  useParams: () => ({ locale: mocks.locale, id: 'h1' }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => `/${mocks.locale}/hotels/h1`,
}));

vi.mock('next-auth/react', () => ({
  useSession: () => ({ status: 'authenticated', data: { user: { name: 'Mona' } } }),
  SessionProvider: ({ children }: { children: React.ReactNode }) => children,
}));

import HotelDetailPage from './page';

const HOTEL = {
  id: 'h1',
  name: 'Nile Grand',
  description: 'A hotel on the river.',
  city: 'Cairo',
  country: 'Egypt',
  currency: 'USD',
  pricePerNight: 100,
  amenities: ['wifi', 'pool'],
  images: [],
  thumbnail: null,
  rating: 4.5,
  reviewCount: 12,
  starRating: 5,
  roomTypes: [{ type: 'Deluxe', price: 100, guests: 2 }],
};

function json(body: unknown, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body } as unknown as Response;
}

let page: Mounted | null = null;

beforeEach(() => {
  mocks.locale = 'ar';
  window.history.replaceState({}, '', '/ar/hotels/h1');
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const u = String(url);
    if (u.includes('/api/hotels?limit=1')) {return json({ hotels: [], pagination: { limit: 1, total: 0 } });}
    if (u.includes('/api/reviews')) {return json({ reviews: [], pagination: { total: 0 } });}
    if (u.includes('/api/favorites')) {return json({ favorites: [] });}
    if (u.includes('/api/hotels/h1')) {return json(HOTEL);}
    return json({});
  }));
});

afterEach(() => {
  page?.unmount();
  page = null;
  vi.unstubAllGlobals();
});

async function renderPage() {
  page = await mount(<HotelDetailPage />);
  await new Promise((r) => setTimeout(r, 0));
  return page.text();
}

describe('row 1: the hotel page speaks the page language', () => {
  it('renders the page in Arabic', async () => {
    const text = await renderPage();

    expect(text).toContain('عن هذا الفندق');
    expect(text).toContain('المرافق');
    expect(text).toContain('اختر نوع الغرفة');
    expect(text).toContain('تقييمات الضيوف');
    expect(text).toContain('احجز إقامتك');
    expect(text).toContain('تسجيل الوصول');
    expect(text).toContain('تسجيل المغادرة');
    expect(text).toContain('الضيوف');
    expect(text).toContain('الغرف');
    expect(text).toContain('احجز الآن');
    expect(text).toContain('لليلة');
    expect(text).toContain('مشاركة');
  });

  it('leaves none of the English page behind', async () => {
    const text = await renderPage();
    for (const english of [
      'About This Hotel',
      'Amenities',
      'Select Room Type',
      'Guest Reviews',
      'Book Your Stay',
      'Check-in',
      'Check-out',
      'Book Now',
      'PER NIGHT',
      'Share',
      'Be the first to review this hotel.',
    ]) {
      expect(text, `English left on the Arabic page: ${english}`).not.toContain(english);
    }
  });

  it('renders English in English', async () => {
    mocks.locale = 'en';
    window.history.replaceState({}, '', '/en/hotels/h1');
    const text = await renderPage();
    expect(text).toContain('About This Hotel');
    expect(text).toContain('Book Your Stay');
    expect(text).not.toContain('عن هذا الفندق');
  });

  it('names the star rating instead of printing bare stars (row 9)', async () => {
    await renderPage();
    const rendered = page!.container.innerHTML;
    expect(rendered).toContain('role="img"');
    expect(rendered).toContain('aria-label="5 نجوم"');
    expect(rendered).not.toContain('aria-label="5 stars"');
  });
});
