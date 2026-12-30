// @vitest-environment jsdom
//
// FE-20: the plan screens printed raw ISO dates.
//
// "Lisbon · 2027-01-05 → 2027-01-09" is a database value on screen. The dates go
// through formatDateRange, the same formatter the plan view's day headings use,
// so both languages read as dates.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { AnchorHTMLAttributes, ReactNode } from 'react';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ locale: 'en' }),
  usePathname: () => '/',
}));
vi.mock('next/link', () => ({
  __esModule: true,
  default: ({ href, children, ...rest }: { href: string; children?: ReactNode } & AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={href} {...rest}>{children}</a>
  ),
}));

import { PlanScreen } from './PlanScreen';
import type { PlanDocument } from '@/lib/plan/schema';

const PLAN = {
  title: 'Five days in Lisbon',
  summary: 'A calm five days.',
  brief: { destination: 'Lisbon', startDate: '2027-01-05', endDate: '2027-01-09', travellers: 2, budget: null, pace: 'balanced', interests: [] },
  days: [],
  checks: [],
  promptVersion: 'plan-v1',
} as unknown as PlanDocument;

const ISO = /\d{4}-\d{2}-\d{2}/;

describe('the plan screen dates', () => {
  it.each([
    ['en', 'Jan'],
    ['ar', 'يناير'],
  ])('are formatted, not ISO, in %s', (locale, month) => {
    const html = renderToStaticMarkup(<PlanScreen plan={PLAN} tripId={null} locale={locale} />);
    const text = html.replace(/<[^>]+>/g, ' ');
    expect(text).toContain(month);
    // The ISO form may still appear in a form value or an attribute; what must
    // not happen is a person reading it.
    const visible = text.replace(/\s+/g, ' ');
    expect(ISO.test(visible), `ISO date on screen: ${visible.slice(0, 200)}`).toBe(false);
  });
});
