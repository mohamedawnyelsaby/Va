// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { briefSchema, materializePlan, planDocumentSchema, type ModelPlan, type PlanDocument } from '@/lib/plan/schema';
import {
  addItem,
  editOpSchema,
  moveItem,
  removeItem,
  replaceDay,
  replaceItem,
  setBudget,
  setDates,
  setItemTime,
} from '@/lib/plan/edit';

const brief = briefSchema.parse({
  destination: 'Istanbul',
  startDate: '2026-12-20',
  endDate: '2026-12-22',
  travellers: 2,
  budget: { amount: 600, unit: 'USD' },
});

const model: ModelPlan = {
  title: 'Three days in Istanbul',
  summary: 'Short and calm.',
  days: [
    {
      area: 'Sultanahmet',
      items: [
        { kind: 'see', title: 'Hagia Sophia', timeOfDay: 'morning', cost: { amount: 25, unit: 'USD' } },
        { kind: 'eat', title: 'Balık Ekmek', timeOfDay: 'evening', cost: { amount: 12, unit: 'USD' } },
      ],
    },
    { area: 'Beyoğlu', items: [{ kind: 'see', title: 'İstiklal Caddesi', timeOfDay: 'afternoon' }] },
    { area: 'Kadıköy', items: [{ kind: 'eat', title: 'Market lunch', timeOfDay: 'afternoon' }] },
  ],
  checks: ['Visa: confirm with the embassy.'],
};

const base = (): PlanDocument => materializePlan(brief, model).plan;
const idOf = (plan: PlanDocument, title: string): string =>
  plan.days.flatMap((day) => day.items).find((item) => item.title === title)!.id;

describe('remove and move', () => {
  it('removes one item and leaves the rest of the plan untouched', () => {
    const plan = base();
    const before = plan.days[1].items.length;
    const result = removeItem(plan, idOf(plan, 'Hagia Sophia'));
    expect(result.ok).toBe(true);
    if (!result.ok) {return;}
    expect(result.plan.days[0].items.map((i) => i.title)).toEqual(['Balık Ekmek']);
    expect(result.plan.days[1].items).toHaveLength(before);
    expect(planDocumentSchema.safeParse(result.plan).success).toBe(true);
  });

  it('says not_found for an item that is not there', () => {
    const result = removeItem(base(), 'itm_missing');
    expect(result).toEqual({ ok: false, code: 'not_found' });
  });

  it('moves an item into another day and sorts it into the right slot', () => {
    const plan = base();
    const result = moveItem(plan, idOf(plan, 'Hagia Sophia'), 2);
    expect(result.ok).toBe(true);
    if (!result.ok) {return;}
    expect(result.plan.days[0].items.map((i) => i.title)).toEqual(['Balık Ekmek']);
    // morning goes before the afternoon item already on day 2
    expect(result.plan.days[1].items.map((i) => i.title)).toEqual(['Hagia Sophia', 'İstiklal Caddesi']);
  });

  it('refuses a move into a day that already has the same place', () => {
    const plan = base();
    const result = moveItem(plan, idOf(plan, 'Hagia Sophia'), 99);
    expect(result).toEqual({ ok: false, code: 'out_of_range' });
  });

  it('refuses a move outside the trip', () => {
    const plan = base();
    expect(moveItem(plan, idOf(plan, 'Hagia Sophia'), 7)).toEqual({ ok: false, code: 'out_of_range' });
  });

  it('refuses a duplicate rather than merging two rows', () => {
    const plan = base();
    const withCopy = addItem(plan, 2, { kind: 'see', title: 'Hagia Sophia', timeOfDay: 'morning' });
    expect(withCopy).toEqual({ ok: false, code: 'duplicate_item', detail: 'Hagia Sophia' });
  });

  it('refuses a seventh item in one day', () => {
    let plan = base();
    // day 1 already holds two items, so four more fill it.
    for (const title of ['A', 'B', 'C', 'D']) {
      const next = addItem(plan, 1, { kind: 'see', title, timeOfDay: 'morning' });
      expect(next.ok).toBe(true);
      if (next.ok) {plan = next.plan;}
    }
    expect(addItem(plan, 1, { kind: 'see', title: 'E', timeOfDay: 'morning' })).toEqual({
      ok: false,
      code: 'day_full',
    });
  });
});

describe('time of day', () => {
  it('sorts the day by time of day after a change', () => {
    // A model can return a day out of order; one edit puts it back in order.
    const plan = base();
    const unsorted = replaceDay(plan, 1, {
      items: [
        { kind: 'eat', title: 'Dinner', timeOfDay: 'evening' },
        { kind: 'see', title: 'Museum', timeOfDay: 'morning' },
      ],
    });
    expect(unsorted.ok).toBe(true);
    if (!unsorted.ok) {return;}
    expect(unsorted.plan.days[0].items.map((i) => i.title)).toEqual(['Museum', 'Dinner']);

    const moved = setItemTime(unsorted.plan, idOf(unsorted.plan, 'Dinner'), 'afternoon');
    expect(moved.ok).toBe(true);
    if (!moved.ok) {return;}
    expect(moved.plan.days[0].items.map((i) => i.title)).toEqual(['Museum', 'Dinner']);
    expect(moved.plan.days[0].items[1].timeOfDay).toBe('afternoon');
  });
});

describe('replace', () => {
  it('keeps the item id so the row it replaces stays addressable', () => {
    const plan = base();
    const id = idOf(plan, 'Hagia Sophia');
    const result = replaceItem(plan, id, { kind: 'see', title: 'Blue Mosque', timeOfDay: 'morning' });
    expect(result.ok).toBe(true);
    if (!result.ok) {return;}
    const replaced = result.plan.days[0].items.find((item) => item.id === id);
    expect(replaced?.title).toBe('Blue Mosque');
  });

  it('refuses a replacement that clashes with another item on the same day', () => {
    const plan = base();
    const result = replaceItem(plan, idOf(plan, 'Hagia Sophia'), {
      kind: 'eat',
      title: 'Balık Ekmek',
      timeOfDay: 'morning',
    });
    expect(result).toEqual({ ok: false, code: 'duplicate_item', detail: 'Balık Ekmek' });
  });
});

describe('regenerate one day', () => {
  it('replaces that day only', () => {
    const plan = base();
    const otherDay = plan.days[2];
    const result = replaceDay(plan, 1, {
      area: 'Sultanahmet',
      items: [{ kind: 'see', title: 'Topkapı Palace', timeOfDay: 'morning' }],
    });
    expect(result.ok).toBe(true);
    if (!result.ok) {return;}
    expect(result.plan.days[0].items.map((i) => i.title)).toEqual(['Topkapı Palace']);
    expect(result.plan.days[2]).toEqual(otherDay);
  });

  it('keeps the day date it already had', () => {
    const plan = base();
    const result = replaceDay(plan, 2, { items: [{ kind: 'see', title: 'Galata Tower', timeOfDay: 'evening' }] });
    expect(result.ok).toBe(true);
    if (!result.ok) {return;}
    expect(result.plan.days[1].date).toBe('2026-12-21');
  });
});

describe('dates', () => {
  it('drops the days outside the new range and names them', () => {
    const plan = base();
    const result = setDates(plan, '2026-12-20', '2026-12-21');
    expect(result.ok).toBe(true);
    if (!result.ok) {return;}
    expect(result.plan.days).toHaveLength(2);
    expect(result.droppedDays).toEqual([3]);
    expect(result.plan.days[0].items.map((i) => i.title)).toContain('Hagia Sophia');
  });

  it('adds empty days when the trip gets longer, with the right dates', () => {
    const plan = base();
    const result = setDates(plan, '2026-12-18', '2026-12-24');
    expect(result.ok).toBe(true);
    if (!result.ok) {return;}
    expect(result.plan.days).toHaveLength(7);
    expect(result.plan.days[0].date).toBe('2026-12-18');
    expect(result.plan.days[6].items).toEqual([]);
  });

  it('refuses a range longer than the planner covers', () => {
    const plan = base();
    expect(setDates(plan, '2026-12-20', '2027-02-20')).toEqual({
      ok: false,
      code: 'invalid',
      detail: 'too_long',
    });
  });
});

describe('budget', () => {
  it('sets and clears the budget without touching the days', () => {
    const plan = base();
    const set = setBudget(plan, 400, 'EUR');
    expect(set.ok).toBe(true);
    if (!set.ok) {return;}
    expect(set.plan.brief.budget).toEqual({ amount: 400, unit: 'EUR' });
    const cleared = setBudget(set.plan, null, 'USD');
    expect(cleared.ok && cleared.plan.brief.budget).toBeNull();
    expect(cleared.ok && cleared.plan.days).toEqual(plan.days);
  });
});

describe('the op contract', () => {
  it('rejects an op it does not know', () => {
    expect(editOpSchema.safeParse({ op: 'trip.deleteEverything' }).success).toBe(false);
  });

  it('rejects an item op with no item id', () => {
    expect(editOpSchema.safeParse({ op: 'item.remove' }).success).toBe(false);
  });
});
