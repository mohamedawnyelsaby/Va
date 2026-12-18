// src/app/[locale]/cities/no-image.test.tsx
//
// A city with no photo used to be rendered with a stock Unsplash photo, so the
// card showed a place that is not that city. It must render no <Image> at all,
// only the designed empty state.
// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { AnchorHTMLAttributes, ReactNode } from 'react';

vi.mock('next/navigation', () => ({
  useParams: () => ({ locale: mocks.locale }),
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

import CitiesPage from '@/app/[locale]/cities/page';
import { renderPage, type RenderedPage } from '../../../../tests/render-page';

const mocks = vi.hoisted(() => ({ locale: 'en' }));

const CITY_WITHOUT_PHOTO = {
  id: 'c1',
  name: 'Lisbon',
  country: 'Portugal',
  thumbnail: null,
  images: [],
  _count: { hotels: 2 },
};

const CITY_WITH_PHOTO = {
  ...CITY_WITHOUT_PHOTO,
  id: 'c2',
  name: 'Porto',
  thumbnail: 'https://cdn.example.com/porto.jpg',
};

function respondWith(cities: unknown[]) {
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ cities }) })));
}

let page: RenderedPage | null = null;

beforeEach(() => {
  mocks.locale = 'en';
  respondWith([]);
});

afterEach(() => {
  page?.unmount();
  page = null;
  vi.unstubAllGlobals();
});

describe('cities page: a city with no photo', () => {
  it('renders no <Image> and shows the empty state instead', async () => {
    respondWith([CITY_WITHOUT_PHOTO]);
    page = await renderPage(<CitiesPage />);

    expect(page.container.textContent).toContain('Lisbon');
    expect(page.container.querySelector('img')).toBeNull();
    const empty = page.container.querySelectorAll('[data-testid="listing-media-empty"]');
    expect(empty).toHaveLength(1);
    expect(empty[0].textContent).toMatch(/no photo/i);
    expect(page.container.querySelector('[data-testid="listing-thumbnail-scrim"]')).toBeNull();
    expect(page.container.querySelector<HTMLElement>('[data-testid="city-card-info"]')?.style.position).toBe('static');
  });

  it('still shows the city\'s own photo when it has one', async () => {
    respondWith([CITY_WITH_PHOTO]);
    page = await renderPage(<CitiesPage />);

    expect(page.container.textContent).toContain('Porto');
    const img = page.container.querySelector('img');
    expect(img?.getAttribute('src')).toBe('https://cdn.example.com/porto.jpg');
    expect(page.container.querySelector('[data-testid="listing-media-empty"]')).toBeNull();
    expect(page.container.querySelector('[data-testid="listing-thumbnail-scrim"]')).not.toBeNull();
    expect(page.container.querySelector<HTMLElement>('[data-testid="city-card-info"]')?.style.position).toBe('absolute');
    expect(page.container.querySelector('[data-testid="listing-thumbnail-scrim"]')).not.toBeNull();
  });
});

// The list is empty by design while the catalogue is closed (a city is only a
// destination when it has a real, bookable hotel), so the page must say when
// destinations open rather than read like a broken page.
describe('cities page: the closed catalogue', () => {
  it('says when destinations open instead of "No Cities Found"', async () => {
    respondWith([]);
    page = await renderPage(<CitiesPage />);

    const text = page.container.textContent ?? '';
    expect(text).not.toContain('No Cities Found');
    expect(text).toContain('Destinations open with the catalogue: hotel listings and bookings are not open yet.');
  });

  it('says the same thing in Arabic', async () => {
    mocks.locale = 'ar';
    respondWith([]);
    page = await renderPage(<CitiesPage />);

    const text = page.container.textContent ?? '';
    expect(text).not.toContain('لا توجد مدن');
    expect(text).toContain('تُفتح الوجهات مع القوائم: قوائم الفنادق والحجوزات غير متاحة حالياً.');
  });
});
