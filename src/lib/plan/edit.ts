// src/lib/plan/edit.ts
// The edits that need no model: remove, move, change the time of day, add a
// prepared item, replace a prepared item, regenerate a prepared day, and the
// two arithmetic ones (dates, budget).
//
// Everything here is pure. The route decides who may edit and when to call a
// model; this module decides what the change does to the document, and says
// plainly when it cannot be made.

import { z } from 'zod';
import { addDays } from '@/lib/stay';
import {
  BUDGET_UNITS,
  titleKey,
  MAX_ITEMS_PER_DAY,
  MAX_TRIP_DAYS,
  TIME_OF_DAY,
  daysBetween,
  isIsoDate,
  sameTitle,
  type BudgetUnit,
  type ModelDay,
  type ModelItem,
  type PlanDay,
  type PlanDocument,
  type PlanItem,
  type TimeOfDay,
} from './schema';

export const editOpSchema = z.discriminatedUnion('op', [
  z.object({ op: z.literal('item.remove'), itemId: z.string().min(1).max(40) }),
  z.object({
    op: z.literal('item.replace'),
    itemId: z.string().min(1).max(40),
    instruction: z.string().trim().max(200).optional(),
  }),
  z.object({
    op: z.literal('item.move'),
    itemId: z.string().min(1).max(40),
    toDayNumber: z.number().int().min(1).max(MAX_TRIP_DAYS),
  }),
  z.object({
    op: z.literal('item.time'),
    itemId: z.string().min(1).max(40),
    timeOfDay: z.enum(TIME_OF_DAY),
  }),
  z.object({
    op: z.literal('item.add'),
    dayNumber: z.number().int().min(1).max(MAX_TRIP_DAYS),
    instruction: z.string().trim().max(200).optional(),
  }),
  z.object({
    op: z.literal('day.regenerate'),
    dayNumber: z.number().int().min(1).max(MAX_TRIP_DAYS),
    instruction: z.string().trim().max(200).optional(),
  }),
  z.object({ op: z.literal('trip.dates'), startDate: z.string(), endDate: z.string() }),
  z.object({
    op: z.literal('trip.budget'),
    amount: z.number().finite().positive().max(1_000_000).nullable(),
    unit: z.enum(BUDGET_UNITS),
  }),
]);

export type EditOp = z.infer<typeof editOpSchema>;

export type EditFailure = 'not_found' | 'duplicate_item' | 'day_full' | 'out_of_range' | 'invalid';

export type EditResult =
  | { ok: true; plan: PlanDocument; droppedDays?: number[] }
  | { ok: false; code: EditFailure; detail?: string };

const TIME_INDEX: Record<TimeOfDay, number> = { morning: 0, afternoon: 1, evening: 2 };

/** Morning, afternoon, evening, keeping the order within a time of day. */
function sortItems(items: PlanItem[]): PlanItem[] {
  return [...items].sort((a, b) => TIME_INDEX[a.timeOfDay] - TIME_INDEX[b.timeOfDay]);
}

let idCounter = 0;
export function newPlanItemId(): string {
  idCounter = (idCounter + 1) % 1_000_000;
  return `itm_${Math.random().toString(36).slice(2, 8)}${idCounter.toString(36)}`;
}

/** Turn a model fragment into a stored item, with an id and the trip's unit. */
export function toPlanItem(item: ModelItem, unit: BudgetUnit | null): PlanItem {
  const cost = item.cost && (!unit || item.cost.unit === unit) ? item.cost : undefined;
  return { ...item, id: newPlanItemId(), ...(cost ? { cost } : { cost: undefined }) };
}

/** True when the place is already somewhere in the trip (a plan names each place once). */
function usedInTrip(plan: PlanDocument, title: string, exceptId?: string): boolean {
  const key = titleKey(title);
  if (!key) {return false;}
  return plan.days.some((day) =>
    day.items.some((item) => item.id !== exceptId && titleKey(item.title) === key)
  );
}

export function findItem(plan: PlanDocument, itemId: string): { day: PlanDay; item: PlanItem } | null {
  for (const day of plan.days) {
    const item = day.items.find((candidate) => candidate.id === itemId);
    if (item) {return { day, item };}
  }
  return null;
}

function withDays(plan: PlanDocument, days: PlanDay[]): PlanDocument {
  return { ...plan, days };
}

export function removeItem(plan: PlanDocument, itemId: string): EditResult {
  const found = findItem(plan, itemId);
  if (!found) {return { ok: false, code: 'not_found' };}
  return {
    ok: true,
    plan: withDays(
      plan,
      plan.days.map((day) =>
        day.dayNumber === found.day.dayNumber
          ? { ...day, items: day.items.filter((item) => item.id !== itemId) }
          : day
      )
    ),
  };
}

export function moveItem(plan: PlanDocument, itemId: string, toDayNumber: number): EditResult {
  const found = findItem(plan, itemId);
  if (!found) {return { ok: false, code: 'not_found' };}
  const target = plan.days.find((day) => day.dayNumber === toDayNumber);
  if (!target) {return { ok: false, code: 'out_of_range' };}
  if (target.dayNumber === found.day.dayNumber) {return { ok: true, plan };}
  if (target.items.some((item) => sameTitle(item.title, found.item.title))) {
    return { ok: false, code: 'duplicate_item', detail: found.item.title };
  }
  if (target.items.length >= MAX_ITEMS_PER_DAY) {
    return { ok: false, code: 'day_full', detail: String(target.dayNumber) };
  }
  return {
    ok: true,
    plan: withDays(
      plan,
      plan.days.map((day) => {
        if (day.dayNumber === found.day.dayNumber) {
          return { ...day, items: day.items.filter((item) => item.id !== itemId) };
        }
        if (day.dayNumber === toDayNumber) {
          return { ...day, items: sortItems([...day.items, found.item]) };
        }
        return day;
      })
    ),
  };
}

export function setItemTime(plan: PlanDocument, itemId: string, timeOfDay: TimeOfDay): EditResult {
  const found = findItem(plan, itemId);
  if (!found) {return { ok: false, code: 'not_found' };}
  return {
    ok: true,
    plan: withDays(
      plan,
      plan.days.map((day) =>
        day.dayNumber === found.day.dayNumber
          ? {
              ...day,
              items: sortItems(
                day.items.map((item) => (item.id === itemId ? { ...item, timeOfDay } : item))
              ),
            }
          : day
      )
    ),
  };
}

/** Add an already-prepared item (the model's answer, or a hand-written one). */
export function addItem(plan: PlanDocument, dayNumber: number, item: ModelItem): EditResult {
  const day = plan.days.find((candidate) => candidate.dayNumber === dayNumber);
  if (!day) {return { ok: false, code: 'out_of_range' };}
  if (day.items.length >= MAX_ITEMS_PER_DAY) {return { ok: false, code: 'day_full' };}
  if (usedInTrip(plan, item.title)) {
    return { ok: false, code: 'duplicate_item', detail: item.title };
  }
  const prepared = toPlanItem(item, plan.brief.budget?.unit ?? null);
  return {
    ok: true,
    plan: withDays(
      plan,
      plan.days.map((candidate) =>
        candidate.dayNumber === dayNumber
          ? { ...candidate, items: sortItems([...candidate.items, prepared]) }
          : candidate
      )
    ),
  };
}

export function replaceItem(plan: PlanDocument, itemId: string, item: ModelItem): EditResult {
  const found = findItem(plan, itemId);
  if (!found) {return { ok: false, code: 'not_found' };}
  if (usedInTrip(plan, item.title, itemId)) {
    return { ok: false, code: 'duplicate_item', detail: item.title };
  }
  const prepared = { ...toPlanItem(item, plan.brief.budget?.unit ?? null), id: itemId };
  return {
    ok: true,
    plan: withDays(
      plan,
      plan.days.map((day) =>
        day.dayNumber === found.day.dayNumber
          ? { ...day, items: sortItems(day.items.map((x) => (x.id === itemId ? prepared : x))) }
          : day
      )
    ),
  };
}

/** Replace one day's content with the model's answer, keeping the day's date. */
export function replaceDay(plan: PlanDocument, dayNumber: number, model: ModelDay): EditResult {
  const day = plan.days.find((candidate) => candidate.dayNumber === dayNumber);
  if (!day) {return { ok: false, code: 'out_of_range' };}
  const unit = plan.brief.budget?.unit ?? null;
  const items: PlanItem[] = [];
  for (const item of model.items) {
    if (items.length >= MAX_ITEMS_PER_DAY) {break;}
    if (items.some((kept) => sameTitle(kept.title, item.title))) {continue;}
    items.push(toPlanItem(item, unit));
  }
  return {
    ok: true,
    plan: withDays(
      plan,
      plan.days.map((candidate) =>
        candidate.dayNumber === dayNumber
          ? {
              ...candidate,
              ...(model.area ? { area: model.area } : { area: undefined }),
              ...(model.theme ? { theme: model.theme } : { theme: undefined }),
              items: sortItems(items),
            }
          : candidate
      )
    ),
  };
}

/**
 * Move the trip to new dates. Days that fall outside the new range are dropped
 * (and named in `droppedDays`), new days are added empty, and every date is
 * rewritten from the new start so no heading can keep a stale weekday.
 */
export function setDates(plan: PlanDocument, startDate: string, endDate: string): EditResult {
  if (!isIsoDate(startDate) || !isIsoDate(endDate) || endDate < startDate) {
    return { ok: false, code: 'invalid', detail: 'dates' };
  }
  const count = daysBetween(startDate, endDate);
  if (count > MAX_TRIP_DAYS) {return { ok: false, code: 'invalid', detail: 'too_long' };}

  const droppedDays = plan.days.filter((day) => day.dayNumber > count).map((day) => day.dayNumber);
  const days: PlanDay[] = [];
  for (let index = 0; index < count; index += 1) {
    const existing = plan.days[index];
    days.push({
      dayNumber: index + 1,
      date: addDays(startDate, index),
      ...(existing?.area ? { area: existing.area } : {}),
      ...(existing?.theme ? { theme: existing.theme } : {}),
      items: existing?.items ?? [],
    });
  }
  return {
    ok: true,
    plan: { ...plan, brief: { ...plan.brief, startDate, endDate }, days },
    droppedDays,
  };
}

export function setBudget(plan: PlanDocument, amount: number | null, unit: BudgetUnit): EditResult {
  return {
    ok: true,
    plan: { ...plan, brief: { ...plan.brief, budget: amount === null ? null : { amount, unit } } },
  };
}
