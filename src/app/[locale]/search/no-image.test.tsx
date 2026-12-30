// src/app/[locale]/search/no-image.test.tsx
//
// Search results fell back to a stock Unsplash photo per category, so a hotel
// with no photo was shown a photograph of some other property. A result with
// no photo must render no <Image> at all, only the designed empty state.
// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { AnchorHTMLAttributes, ReactNode } from 'react';

vi.mock('next/navigation', () => ({
  useParams: () => ({ locale: 'en' }),
  useSearchParams: () => new URLSearchParams('q=lisbon'),
  // FE-14: the page writes the URL through the router now.
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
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

import SearchPage from '@/app/[locale]/search/page';
import { renderPage, type RenderedPage } from '../../../../tests/render-page';

const RESULTS = {
  query: 'lisbon',
  hotels: [{ id: 'h1', name: 'Hotel Sem Foto', city: 'Lisbon', country: 'Portugal', rating: 4.2, pricePerNight: 90, currency: 'EUR' }],
  cities: [{ id: 'c1', name: 'Cidade Sem Foto', country: 'Portugal' }],
  attractions: [{ id: 'a1', name: 'Attraction Sem Foto', city: 'Lisbon', country: 'Portugal', ticketPrice: 12, currency: 'EUR' }],
  restaurants: [{ id: 'r1', name: 'Restaurant Sem Foto', city: 'Lisbon', country: 'Portugal', priceRange: '€€' }],
};

const WITH_PHOTOS = {
  ...RESULTS,
  hotels: [{ ...RESULTS.hotels[0], thumbnail: 'https://cdn.example.com/h1.jpg' }],
  cities: [{ ...RESULTS.cities[0], thumbnail: 'https://cdn.example.com/c1.jpg' }],
  attractions: [{ ...RESULTS.attractions[0], thumbnail: 'https://cdn.example.com/a1.jpg' }],
  restaurants: [{ ...RESULTS.restaurants[0], thumbnail: 'https://cdn.example.com/r1.jpg' }],
};

function respondWith(results: typeof RESULTS) {
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, json: async () => results })));
}

let page: RenderedPage | null = null;

beforeEach(() => {
  respondWith(RESULTS);
});

afterEach(() => {
  page?.unmount();
  page = null;
  vi.unstubAllGlobals();
});

describe('search page: results with no photo', () => {
  it('renders no <Image> and one empty state per result', async () => {
    page = await renderPage(<SearchPage />);

    expect(page.container.textContent).toContain('Hotel Sem Foto');
    expect(page.container.querySelector('img')).toBeNull();
    // hotels + cities
    expect(page.container.querySelectorAll('[data-testid="listing-media-empty"]')).toHaveLength(2);
  });

  it('still shows each result\'s own photo when it has one', async () => {
    respondWith(WITH_PHOTOS);
    page = await renderPage(<SearchPage />);

    expect(page.container.textContent).toContain('Hotel Sem Foto');
    const sources = [...page.container.querySelectorAll('img')].map((img) => img.getAttribute('src'));
    expect(sources).toContain('https://cdn.example.com/h1.jpg');
    expect(sources).toContain('https://cdn.example.com/c1.jpg');
    expect(page.container.querySelector('[data-testid="listing-media-empty"]')).toBeNull();
  });

  // Attractions and restaurants have no checkout and their pages answer 404, so
  // the search page must not render them even if the API hands them over.
  it('never renders an attractions or restaurants group', async () => {
    page = await renderPage(<SearchPage />);

    const text = page.container.textContent ?? '';
    expect(text).not.toContain('Attraction Sem Foto');
    expect(text).not.toContain('Restaurant Sem Foto');

    const hrefs = [...page.container.querySelectorAll('a')].map((a) => a.getAttribute('href') ?? '');
    expect(hrefs.some((href) => href.includes('/attractions'))).toBe(false);
    expect(hrefs.some((href) => href.includes('/restaurants'))).toBe(false);
  });
});
