// src/app/[locale]/attractions/[id]/no-image.test.tsx
//
// The hero fell back to a stock Unsplash photo, so an attraction with no photos
// was shown a photograph of a different place. It must render no <Image> at
// all, only the designed empty state.
// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { AnchorHTMLAttributes, ReactNode } from 'react';

vi.mock('next/navigation', () => ({
  useParams: () => ({ locale: 'en', id: 'a1' }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/en/attractions/a1',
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

import AttractionDetailPage from '@/app/[locale]/attractions/[id]/page';
import { renderPage, type RenderedPage } from '../../../../../tests/render-page';

const ATTRACTION = {
  id: 'a1',
  name: 'Attraction Sem Fotos',
  description: 'An attraction whose supplier has not sent any photographs.',
  category: 'Museum',
  address: 'Rua 1',
  city: 'Lisbon',
  country: 'Portugal',
  ticketPrice: 12,
  currency: 'EUR',
  accessibility: [],
  images: [] as string[],
  thumbnail: null as string | null,
  isPopular: false,
  rating: 4.1,
  reviewCount: 5,
};

function respondWith(attraction: typeof ATTRACTION) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      const body = url.includes('/api/attractions/')
        ? attraction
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
  respondWith(ATTRACTION);
});

afterEach(() => {
  page?.unmount();
  page = null;
  vi.unstubAllGlobals();
});

describe('attraction detail page: an attraction with no photos', () => {
  it('renders no <Image> and shows the empty state instead', async () => {
    page = await renderPage(<AttractionDetailPage />);

    expect(page.container.textContent).toContain('Attraction Sem Fotos');
    expect(page.container.querySelector('img')).toBeNull();
    const empty = page.container.querySelectorAll('[data-testid="listing-media-empty"]');
    expect(empty).toHaveLength(1);
    expect(empty[0].textContent).toMatch(/no photo/i);
    const titleBlock = page.container.querySelector<HTMLElement>('[data-testid="detail-hero-title"]');
    expect(titleBlock).not.toBeNull();
    expect(titleBlock?.style.position).toBe('static');
  });

  it('still shows the attraction\'s own photos when it has them', async () => {
    respondWith({
      ...ATTRACTION,
      images: ['https://cdn.example.com/a1-1.jpg', 'https://cdn.example.com/a1-2.jpg'],
    });
    page = await renderPage(<AttractionDetailPage />);

    expect(page.container.textContent).toContain('Attraction Sem Fotos');
    const sources = [...page.container.querySelectorAll('img')].map((img) => img.getAttribute('src'));
    expect(sources).toContain('https://cdn.example.com/a1-1.jpg');
    expect(page.container.querySelector('[data-testid="listing-media-empty"]')).toBeNull();
  });
});
