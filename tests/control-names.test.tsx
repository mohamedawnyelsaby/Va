// @vitest-environment jsdom
//
// FE-11: two fields on the search and plan screens were announced as unnamed
// text boxes - a placeholder is a hint, not a name, and it disappears the moment
// someone types.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { AnchorHTMLAttributes, ReactNode } from 'react';

let currentLocale = 'en';

vi.mock('next/navigation', () => ({
  useParams: () => ({ locale: currentLocale }),
  useSearchParams: () => new URLSearchParams('q=lisbon'),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/',
}));

vi.mock('next/link', () => ({
  __esModule: true,
  default: ({ href, children, ...rest }: { href: string; children?: ReactNode } & AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={href} {...rest}>{children}</a>
  ),
}));

vi.mock('next/image', () => ({
  __esModule: true,
  default: ({ alt }: { alt: string }) => <img alt={alt} />,
}));

import SearchPage from '@/app/[locale]/search/page';
import { PlanScreen } from '@/components/plan/PlanScreen';
import type { PlanDocument } from '@/lib/plan/schema';
import { renderPage, type RenderedPage } from './render-page';

const RESULTS = { query: 'lisbon', hotels: [], cities: [], attractions: [], restaurants: [] };

let rendered: RenderedPage | null = null;

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => RESULTS })));
});

afterEach(() => {
  rendered?.unmount();
  rendered = null;
  vi.unstubAllGlobals();
});

const PLAN = {
  title: 'Five days in Rome',
  summary: 'A calm five days.',
  brief: { destination: 'Rome', startDate: '2026-05-01', endDate: '2026-05-05', travellers: 2, budget: null, pace: 'balanced', interests: [] },
  days: [],
  checks: [],
  promptVersion: 'plan-v1',
} as unknown as PlanDocument;

describe('the search field', () => {
  it.each([
    ['en', 'Search hotels and cities'],
    ['ar', 'ابحث عن الفنادق والمدن'],
  ])('has a name in %s', async (locale, label) => {
    currentLocale = locale;
    rendered = await renderPage(<SearchPage />);
    const input = rendered.container.querySelector(`input[aria-label="${label}"]`);
    expect(input, `no input named ${label}`).not.toBeNull();
  });
});

describe('the share field', () => {
  it.each([
    ['en', 'Share link'],
    ['ar', 'رابط المشاركة'],
  ])('has a name in %s', (locale, label) => {
    const html = renderToStaticMarkup(
      <PlanScreen plan={PLAN} tripId={null} locale={locale} share={{ enabled: true, token: 't0k3n' }} />
    );
    expect(html).toContain(`aria-label="${label}"`);
  });
});
