// @vitest-environment node
import { describe, it, expect } from 'vitest';
import {
  briefSchema,
  daysBetween,
  materializePlan,
  planDocumentSchema,
  planTotals,
  sameTitle,
  type ModelPlan,
} from '@/lib/plan/schema';

const brief = {
  destination: 'Istanbul, Türkiye',
  startDate: '2026-12-20',
  endDate: '2026-12-24',
  travellers: 2,
  budget: { amount: 900, unit: 'USD' as const },
  pace: 'balanced' as const,
  interests: ['food' as const],
};

const model = (days: ModelPlan['days']): ModelPlan => ({
  title: '5 days in Istanbul',
  summary: 'Two areas, one long dinner.',
  days,
  checks: ['Visa rules: confirm with the Turkish embassy.'],
});

const day = (titles: string[]) => ({
  area: 'Sultanahmet',
  items: titles.map((title, index) => ({
    kind: 'see' as const,
    title,
    timeOfDay: (['morning', 'afternoon', 'evening'] as const)[index % 3],
  })),
});

describe('the brief', () => {
  it('counts days inclusively', () => {
    expect(daysBetween('2026-12-20', '2026-12-24')).toBe(5);
    expect(daysBetween('2026-12-20', '2026-12-20')).toBe(1);
  });

  it('refuses an end date before the start', () => {
    const parsed = briefSchema.safeParse({ ...brief, startDate: '2026-12-24', endDate: '2026-12-20' });
    expect(parsed.success).toBe(false);
  });

  it('refuses more than 21 days', () => {
    const parsed = briefSchema.safeParse({ ...brief, endDate: '2027-01-20' });
    expect(parsed.success).toBe(false);
  });

  it('refuses a date that is not a date', () => {
    expect(briefSchema.safeParse({ ...brief, startDate: '20/12/2026' }).success).toBe(false);
  });

  it('defaults the pace and the interests', () => {
    const parsed = briefSchema.parse({
      destination: 'Cairo',
      startDate: '2026-12-20',
      endDate: '2026-12-22',
      travellers: 1,
    });
    expect(parsed.pace).toBe('balanced');
    expect(parsed.interests).toEqual([]);
    expect(parsed.budget).toBeNull();
  });
});

describe('materializePlan', () => {
  it('gives every item a unique id and every day the date from the brief', () => {
    const { plan } = materializePlan(briefSchema.parse(brief), model([day(['Hagia Sophia']), day(['Grand Bazaar'])]));
    const ids = plan.days.flatMap((d) => d.items.map((i) => i.id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(plan.days.map((d) => d.date)).toEqual([
      '2026-12-20',
      '2026-12-21',
      '2026-12-22',
      '2026-12-23',
      '2026-12-24',
    ]);
    expect(plan.days[4].items).toEqual([]);
  });

  it('drops days the model invented beyond the dates, and says which', () => {
    const { plan, removed } = materializePlan(
      briefSchema.parse(brief),
      model([day(['A']), day(['B']), day(['C']), day(['D']), day(['E']), day(['F'])])
    );
    expect(plan.days).toHaveLength(5);
    expect(removed).toEqual(['F']);
  });

  it('keeps at most six items a day and no repeated place', () => {
    const { plan, removed } = materializePlan(
      briefSchema.parse(brief),
      model([day(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'A'])])
    );
    expect(plan.days[0].items).toHaveLength(6);
    expect(removed).toEqual(['G', 'A']);
  });

  it('drops a cost in a unit the brief did not ask for rather than converting it', () => {
    const { plan } = materializePlan(briefSchema.parse(brief), {
      ...model([
        {
          items: [
            { kind: 'see', title: 'Museum', timeOfDay: 'morning', cost: { amount: 20, unit: 'EUR' } },
            { kind: 'eat', title: 'Lunch', timeOfDay: 'afternoon', cost: { amount: 15, unit: 'USD' } },
          ],
        },
      ]),
    });
    expect(plan.days[0].items[0].cost).toBeUndefined();
    expect(plan.days[0].items[1].cost).toEqual({ amount: 15, unit: 'USD' });
  });

  it('always leaves the traveller something to check', () => {
    const { plan } = materializePlan(briefSchema.parse(brief), { ...model([day(['A'])]), checks: [] });
    expect(plan.checks).toHaveLength(1);
  });

  it('produces a document the stored schema accepts', () => {
    const { plan } = materializePlan(briefSchema.parse(brief), model([day(['A', 'B']), day(['C'])]));
    expect(planDocumentSchema.safeParse(plan).success).toBe(true);
  });
});

describe('planTotals', () => {
  it('adds up only the estimates in the budget unit', () => {
    const { plan } = materializePlan(briefSchema.parse(brief), {
      ...model([
        {
          items: [
            { kind: 'see', title: 'Museum', timeOfDay: 'morning', cost: { amount: 25, unit: 'USD' } },
            { kind: 'eat', title: 'Dinner', timeOfDay: 'evening', cost: { amount: 40, unit: 'USD' } },
          ],
        },
      ]),
    });
    const totals = planTotals(plan);
    expect(totals.estimated).toBe(65);
    expect(totals.budget).toBe(900);
    expect(totals.over).toBe(false);
  });

  it('reports a plan over budget', () => {
    const { plan } = materializePlan(briefSchema.parse({ ...brief, budget: { amount: 50, unit: 'USD' } }), {
      ...model([
        { items: [{ kind: 'eat', title: 'Dinner', timeOfDay: 'evening', cost: { amount: 80, unit: 'USD' } }] },
      ]),
    });
    expect(planTotals(plan).over).toBe(true);
  });
});

describe('sameTitle', () => {
  it('folds case, accents and punctuation', () => {
    expect(sameTitle('İstiklal Caddesi', 'istiklal caddesi')).toBe(true);
    expect(sameTitle('Balık Ekmek', 'balik-ekmek')).toBe(true);
    expect(sameTitle('Grand Bazaar', 'Spice Bazaar')).toBe(false);
    expect(sameTitle('', '')).toBe(false);
  });
});
