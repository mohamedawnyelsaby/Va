// src/app/[locale]/attractions/no-image.test.tsx
//
// An attraction with no photo used to be rendered with a stock Unsplash photo,
// so the card showed a place that is not that attraction. It must render no
// <Image> at all, only the designed empty state.
// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { AnchorHTMLAttributes, ReactNode } from 'react';

vi.mock('next/navigation', () => ({
  useParams: () => ({ locale: 'en' }),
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

import AttractionsPage from '@/app/[locale]/attractions/page';
import { renderPage, type RenderedPage } from '../../../../tests/render-page';

const ATTRACTION_WITHOUT_PHOTO = {
  id: 'a1',
  name: 'Attraction Sem Foto',
  category: 'Museum',
  city: 'Lisbon',
  country: 'Portugal',
  thumbnail: null,
  isPopular: false,
  rating: 4.1,
  duration: null,
  ticketPrice: 12,
  currency: 'EUR',
};

const ATTRACTION_WITH_PHOTO = {
  ...ATTRACTION_WITHOUT_PHOTO,
  id: 'a2',
  name: 'Attraction Com Foto',
  thumbnail: 'https://cdn.example.com/a2.jpg',
};

function respondWith(attractions: unknown[]) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({ ok: true, json: async () => ({ attractions, pagination: { page: 1, limit: 12, total: attractions.length, totalPages: 1 } }) }))
  );
}

let page: RenderedPage | null = null;

beforeEach(() => {
  respondWith([]);
});

afterEach(() => {
  page?.unmount();
  page = null;
  vi.unstubAllGlobals();
});

describe('attractions page: an attraction with no photo', () => {
  it('renders no <Image> and shows the empty state instead', async () => {
    respondWith([ATTRACTION_WITHOUT_PHOTO]);
    page = await renderPage(<AttractionsPage />);

    expect(page.container.textContent).toContain('Attraction Sem Foto');
    expect(page.container.querySelector('img')).toBeNull();
    const empty = page.container.querySelectorAll('[data-testid="listing-media-empty"]');
    expect(empty).toHaveLength(1);
    expect(empty[0].textContent).toMatch(/no photo/i);
    expect(page.container.querySelector('[data-testid="listing-thumbnail-scrim"]')).toBeNull();
  });

  it('still shows the attraction\'s own photo when it has one', async () => {
    respondWith([ATTRACTION_WITH_PHOTO]);
    page = await renderPage(<AttractionsPage />);

    expect(page.container.textContent).toContain('Attraction Com Foto');
    const img = page.container.querySelector('img');
    expect(img?.getAttribute('src')).toBe('https://cdn.example.com/a2.jpg');
    expect(page.container.querySelector('[data-testid="listing-media-empty"]')).toBeNull();
  });
});
