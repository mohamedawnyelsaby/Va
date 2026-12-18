// @vitest-environment jsdom
// Pi's rule is that every amount a traveller reads in this app is in Pi, and
// the plan card promises it in words: "Costs are estimates in Pi. Nothing here
// is booked." The planner used to print the unit it stored next to each cost,
// so a plan estimated in dollars showed "≈ 40 USD" directly under that line.
//
// These are render tests on purpose. The unit was in the pixels, not in a
// constant, so a type check and a passing build said nothing about it. They
// fail on the tree that shipped "≈ 40 USD".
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

describe('a plan item cost', () => {
  it('renders in Pi when the plan was estimated in a fiat currency', () => {
    const html = markupOf(<PlanView plan={makePlan(null, 'USD')} locale="en" />);
    expect(html).not.toMatch(FIAT);
    expect(html).toContain('π');
    expect(html).toContain('π 125.66');
  });

  it('renders in Pi when the plan was estimated in Pi', () => {
    const html = markupOf(<PlanView plan={makePlan({ amount: 600, unit: 'Pi' }, 'Pi')} locale="en" />);
    expect(html).not.toMatch(FIAT);
    expect(html).toContain('π 40');
  });

  it('renders in Pi in Arabic too', () => {
    const html = markupOf(<PlanView plan={makePlan(null, 'USD')} locale="ar" />);
    expect(html).not.toMatch(FIAT);
    expect(html).toContain('π');
  });
});

describe('the plan totals card', () => {
  it('shows a Pi total and the Pi promise for a plan estimated in dollars', () => {
    const html = markupOf(
      <PlanScreen plan={makePlan({ amount: 600, unit: 'USD' }, 'USD')} tripId={null} locale="en" />
    );
    expect(html).not.toMatch(FIAT);
    expect(html).toContain('π 125.66');
    expect(html).toContain('Costs are estimates in Pi. Nothing here is booked.');
  });

  it('shows a Pi total for a plan with no budget at all', () => {
    const html = markupOf(<PlanScreen plan={makePlan(null, 'USD')} tripId={null} locale="en" />);
    expect(html).not.toMatch(FIAT);
    // The item still carries a cost, so the total is not a meaningless zero.
    expect(html).toContain('π 125.66');
    expect(html).toContain('Costs are estimates in Pi');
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
