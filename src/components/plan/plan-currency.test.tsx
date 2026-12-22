// @vitest-environment jsdom
// The planner has no exchange rate and no real prices, so it shows a level in
// words. These are render tests: an amount or a fiat unit would be in the
// pixels, where a type check and a passing build say nothing about it.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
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

import { PlanView } from './PlanView';
import { PlanScreen } from './PlanScreen';
import { planAmount, planPiTotals } from '@/lib/plan/display';
import type { PlanDocument } from '@/lib/plan/schema';

/** Any fiat currency, as a code or as a symbol. */
const FIAT = /\b(USD|EUR|EGP|GBP|JPY|SAR|AED)\b|[$€£¥₤]/;

type Unit = 'Pi' | 'USD' | 'EUR' | 'EGP';

function makePlan(budget: { amount: number; unit: Unit } | null, costUnit: Unit): PlanDocument {
  return {
    title: 'Five days in Rome',
    summary: 'A calm five days, one neighbourhood at a time.',
    brief: {
      destination: 'Rome',
      startDate: '2026-05-01',
      endDate: '2026-05-05',
      travellers: 2,
      budget,
      pace: 'balanced',
      interests: [],
    },
    days: [
      {
        dayNumber: 1,
        date: '2026-05-01',
        area: 'Trastevere',
        theme: 'old streets',
        items: [
          {
            id: 'item-1',
            kind: 'eat',
            title: 'Lunch in Trastevere',
            timeOfDay: 'afternoon',
            durationMin: 60,
            cost: { amount: 40, unit: costUnit },
            priceLevel: 'medium',
            note: 'Book nothing; walk in.',
          },
        ],
      },
    ],
    checks: ['Confirm opening hours with the venue.'],
    promptVersion: 'plan-v1',
  } as unknown as PlanDocument;
}

const markupOf = (node: ReactNode): string => renderToStaticMarkup(<>{node}</>);

beforeEach(() => {
  // A non-1:1 rate, so a figure cannot hide behind "1 USD = 1 Pi": 40 USD is
  // 125.66 Pi at this rate, the same PI_PER_USD the server charges with.
  process.env.NEXT_PUBLIC_PI_RATES = JSON.stringify({ USD: 3.1416, EUR: 3.4, EGP: 0.06 });
});

afterEach(() => {
  delete process.env.NEXT_PUBLIC_PI_RATES;
});

describe('a plan item price', () => {
  it.each([
    ['en', 'Mid-range'],
    ['ar', 'متوسط'],
  ])('is a level in words in %s, never an amount', (locale, word) => {
    const html = markupOf(<PlanView plan={makePlan(null, 'USD')} locale={locale} />);
    expect(html).toContain(word);
    expect(html).not.toContain('π');
    expect(html).not.toMatch(FIAT);
  });
});

describe('the plan screen', () => {
  it('shows no total and labels the traveller count', () => {
    const html = markupOf(
      <PlanScreen plan={makePlan({ amount: 600, unit: 'USD' }, 'USD')} tripId={null} locale="en" />
    );
    expect(html).not.toContain('π');
    expect(html).not.toMatch(FIAT);
    expect(html).toContain('2 travellers');
    expect(html).toContain('Price levels are rough guesses.');
  });
});

describe('the display helpers', () => {
  it('never print a fiat code or symbol, whatever unit the data carries', () => {
    for (const unit of ['Pi', 'USD', 'EUR', 'EGP'] as const) {
      const label = planAmount(40, unit);
      expect(label, `${unit} must render as Pi`).toMatch(/^π /);
      expect(label).not.toMatch(FIAT);
    }
  });

  it('converts a legacy total with the same rates the server charges with', () => {
    expect(planPiTotals(makePlan({ amount: 600, unit: 'USD' }, 'USD'))).toEqual({
      estimated: 125.66,
      budget: 1884.96,
      over: false,
    });
    expect(planPiTotals(makePlan({ amount: 20, unit: 'Pi' }, 'Pi'))).toEqual({
      estimated: 40,
      budget: 20,
      over: true,
    });
  });
});
