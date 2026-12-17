// src/app/[locale]/hotels/[id]/no-image.test.tsx
//
// The hero fell back to a stock Unsplash photo, so a hotel with no photos was
// shown a photograph of a different property. It must render no <Image> at
// all, only the designed empty state.
// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { AnchorHTMLAttributes, ReactNode } from 'react';

vi.mock('next/navigation', () => ({
  useParams: () => ({ locale: 'en', id: 'h1' }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/en/hotels/h1',
}));

vi.mock('next-auth/react', () => ({
  useSession: () => ({ status: 'unauthenticated', data: null }),
}));

vi.mock('next/link', () => ({
  __esModule: true,
  default: ({ href, children, ...rest }: { href: string; children?: ReactNode } & AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={href} {...rest}>{children}</a>
  ),
}));

// Every <Image> the page renders becomes a real <img>, which is what the test looks for.
vi.mock('next/image', () => ({
  __esModule: true,
  // eslint-disable-next-line @next/next/no-img-element -- the stub IS the assertion: no <Image> may render
  default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}));

import HotelDetailPage from '@/app/[locale]/hotels/[id]/page';
import { renderPage, type RenderedPage } from '../../../../../tests/render-page';

const HOTEL = {
  id: 'h1',
  name: 'Hotel Sem Fotos',
  description: 'A hotel whose supplier has not sent any photographs.',
  city: 'Lisbon',
  country: 'Portugal',
  currency: 'EUR',
  pricePerNight: 120,
  amenities: ['WiFi'],
  images: [] as string[],
  thumbnail: null as string | null,
  rating: 4.4,
  reviewCount: 7,
  starRating: 4,
  roomTypes: [{ type: 'Standard', price: 120, beds: 1, guests: 2 }],
  cityRelation: { name: 'Lisbon', country: 'Portugal' },
};

function respondWith(hotel: typeof HOTEL) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      const body = url.includes('/api/hotels/')
        ? hotel
        : url.includes('/api/reviews')
          ? { reviews: [], total: 0, pagination: { page: 1, limit: 5, total: 0, totalPages: 0 } }
          : {};
      return { ok: true, status: 200, json: async () => body };
    })
  );
}

let page: RenderedPage | null = null;

beforeEach(() => {
  localStorage.clear();
  respondWith(HOTEL);
});

afterEach(() => {
  page?.unmount();
  page = null;
  vi.unstubAllGlobals();
});

describe('hotel detail page: a hotel with no photos', () => {
  it('renders no <Image> and shows the empty state instead', async () => {
    page = await renderPage(<HotelDetailPage />);

    expect(page.container.textContent).toContain('Hotel Sem Fotos');
    expect(page.container.querySelector('img')).toBeNull();
    const empty = page.container.querySelectorAll('[data-testid="listing-media-empty"]');
    expect(empty).toHaveLength(1);
    expect(empty[0].textContent).toMatch(/no photo/i);

    // The page has no hero test id, so assert structurally from its hotel heading.
    const hotelHeading = [...page.container.querySelectorAll('h1')].find((heading) => heading.textContent?.trim() === HOTEL.name);
    const infoBlock = hotelHeading?.parentElement?.parentElement?.parentElement as HTMLElement | null | undefined;
    expect(hotelHeading).toBeDefined();
    expect(infoBlock?.style.position).toBe('static');
  });

  it('still shows the hotel\'s own photos when it has them', async () => {
    respondWith({
      ...HOTEL,
      images: ['https://cdn.example.com/h1-1.jpg', 'https://cdn.example.com/h1-2.jpg'],
    });
    page = await renderPage(<HotelDetailPage />);

    expect(page.container.textContent).toContain('Hotel Sem Fotos');
    const sources = [...page.container.querySelectorAll('img')].map((img) => img.getAttribute('src'));
    expect(sources).toContain('https://cdn.example.com/h1-1.jpg');
    expect(page.container.querySelector('[data-testid="listing-media-empty"]')).toBeNull();
    const hotelHeading = [...page.container.querySelectorAll('h1')].find((heading) => heading.textContent?.trim() === HOTEL.name);
    const infoBlock = hotelHeading?.parentElement?.parentElement?.parentElement as HTMLElement | null | undefined;
    expect(infoBlock?.style.position).toBe('absolute');
  });
});
