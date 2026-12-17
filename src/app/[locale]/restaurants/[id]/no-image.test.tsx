// src/app/[locale]/restaurants/[id]/no-image.test.tsx
//
// The hero fell back to a stock Unsplash photo, so a restaurant with no photo
// was shown a photograph of a different place. It must render no <Image> at
// all, only the designed empty state.
// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { AnchorHTMLAttributes, ReactNode } from 'react';

vi.mock('next/navigation', () => ({
  useParams: () => ({ locale: 'en', id: 'r1' }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/en/restaurants/r1',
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

import RestaurantDetailPage from '@/app/[locale]/restaurants/[id]/page';
import { renderPage, type RenderedPage } from '../../../../../tests/render-page';

const RESTAURANT = {
  id: 'r1',
  name: 'Restaurant Sem Foto',
  description: 'A restaurant whose supplier has not sent any photographs.',
  cuisine: ['Portuguese'],
  priceRange: '$$',
  city: 'Lisbon',
  country: 'Portugal',
  reservationRequired: false,
  features: [] as string[],
  thumbnail: null as string | null,
  rating: 4.3,
  reviewCount: 9,
};

function respondWith(restaurant: typeof RESTAURANT) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: true, status: 200, json: async () => restaurant }))
  );
}

let page: RenderedPage | null = null;

beforeEach(() => {
  localStorage.clear();
  respondWith(RESTAURANT);
});

afterEach(() => {
  page?.unmount();
  page = null;
  vi.unstubAllGlobals();
});

describe('restaurant detail page: a restaurant with no photo', () => {
  it('renders no <Image> and shows the empty state instead', async () => {
    page = await renderPage(<RestaurantDetailPage />);

    expect(page.container.textContent).toContain('Restaurant Sem Foto');
    expect(page.container.querySelector('img')).toBeNull();
    const empty = page.container.querySelectorAll('[data-testid="listing-media-empty"]');
    expect(empty).toHaveLength(1);
    expect(empty[0].textContent).toMatch(/no photo/i);
    const titleBlock = page.container.querySelector<HTMLElement>('[data-testid="detail-hero-title"]');
    expect(titleBlock).not.toBeNull();
    expect(titleBlock?.style.position).toBe('static');
  });

  it('still shows the restaurant\'s own photo when it has one', async () => {
    respondWith({ ...RESTAURANT, thumbnail: 'https://cdn.example.com/r1.jpg' });
    page = await renderPage(<RestaurantDetailPage />);

    expect(page.container.textContent).toContain('Restaurant Sem Foto');
    const sources = [...page.container.querySelectorAll('img')].map((img) => img.getAttribute('src'));
    expect(sources).toContain('https://cdn.example.com/r1.jpg');
    expect(page.container.querySelector('[data-testid="listing-media-empty"]')).toBeNull();
  });
});
