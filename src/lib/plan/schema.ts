// src/lib/plan/schema.ts
// The trip plan: what the traveller supplies (the brief), what the model
// returns, and what is stored. One module so the API, the pages and the tests
// all agree on the same shape.
//
// Rules that matter:
// - Item ids are assigned here, never by the model, so two items can never
//   share one and an edit can always name what it changes.
// - A day's date is derived from the brief, never trusted from the model.
// - The model returns a fragment of days with no ids and no dates; materialize
//   turns it into the stored document and reports exactly what it dropped.

import { z } from 'zod';
import { addDays } from '@/lib/stay';

export const PLAN_SCHEMA_VERSION = 1;
export const PLAN_PROMPT_VERSION = 1;

export const MAX_TRIP_DAYS = 10;
export const MAX_TRAVELLERS = 20;
export const MAX_ITEMS_PER_DAY = 6;
export const MAX_CHECKS = 6;

export const BUDGET_UNITS = ['USD', 'EGP', 'EUR', 'Pi'] as const;
export type BudgetUnit = (typeof BUDGET_UNITS)[number];

export const PACES = ['relaxed', 'balanced', 'packed'] as const;
export type Pace = (typeof PACES)[number];

export const INTERESTS = [
  'food',
  'history',
  'art',
  'nature',
  'nightlife',
  'shopping',
  'family',
  'religious',
] as const;
export type Interest = (typeof INTERESTS)[number];

export const TIME_OF_DAY = ['morning', 'afternoon', 'evening'] as const;
export type TimeOfDay = (typeof TIME_OF_DAY)[number];

// A rough level in words. The app has no exchange rate and no real prices, so a
// figure in Pi would look far more exact than it is.
export const PRICE_LEVELS = ['free', 'low', 'medium', 'high'] as const;
export type PriceLevel = (typeof PRICE_LEVELS)[number];

export const ITEM_KINDS = ['see', 'eat', 'move', 'stay', 'note'] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) {return false;}
  const d = new Date(`${value}T00:00:00`);
  return !Number.isNaN(d.getTime());
}

/** Inclusive day count: 20 Dec to 24 Dec is 5 days. */
export function daysBetween(startDate: string, endDate: string): number {
  const a = new Date(`${startDate}T00:00:00`).getTime();
  const b = new Date(`${endDate}T00:00:00`).getTime();
  return Math.round((b - a) / 86_400_000) + 1;
}

/** Case, accents, punctuation and spacing folded away, for duplicate checks. */
export function titleKey(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    // Letters that do not decompose, so "Balık" and "balik" match.
    .replace(/[ıłøđ]/g, (letter) => ({ 'ı': 'i', 'ł': 'l', 'ø': 'o', 'đ': 'd' })[letter] ?? letter)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export function sameTitle(a: string, b: string): boolean {
  const key = titleKey(a);
  return key.length > 0 && key === titleKey(b);
}

const isoDateField = z
  .string()
  .refine(isIsoDate, { message: 'Expected a date as YYYY-MM-DD' });

const budgetSchema = z
  .object({
    amount: z.number().finite().positive().max(1_000_000),
    unit: z.enum(BUDGET_UNITS),
  })
  .nullable();

/** What the traveller supplies. This is the only input to generation. */
export const briefSchema = z
  .object({
    destination: z.string().trim().min(2).max(80),
    startDate: isoDateField,
    endDate: isoDateField,
    travellers: z.number().int().min(1).max(MAX_TRAVELLERS),
    budget: budgetSchema.default(null),
    pace: z.enum(PACES).default('balanced'),
    interests: z.array(z.enum(INTERESTS)).max(3).default([]),
  })
  .superRefine((brief, ctx) => {
    if (!isIsoDate(brief.startDate) || !isIsoDate(brief.endDate)) {return;}
    if (brief.endDate < brief.startDate) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['endDate'], message: 'The end date is before the start date' });
      return;
    }
    const days = daysBetween(brief.startDate, brief.endDate);
    if (days > MAX_TRIP_DAYS) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['endDate'],
        message: `A plan covers at most ${MAX_TRIP_DAYS} days`,
      });
    }
  });

export type Brief = z.infer<typeof briefSchema>;

/** The shape the model is asked to return: no ids, no dates, no totals. */
const modelCostSchema = z.object({
  amount: z.number().finite().min(0).max(1_000_000),
  unit: z.enum(BUDGET_UNITS),
});

export const modelItemSchema = z.object({
  kind: z.enum(ITEM_KINDS).default('see'),
  title: z.string().trim().min(1).max(120),
  timeOfDay: z.enum(TIME_OF_DAY).default('morning'),
  durationMin: z.number().int().min(5).max(720).optional(),
  cost: modelCostSchema.optional(),
  // A level the model got wrong is dropped; it must not fail the whole plan.
  priceLevel: z.enum(PRICE_LEVELS).optional().catch(undefined),
  note: z.string().trim().max(240).optional(),
});
export type ModelItem = z.infer<typeof modelItemSchema>;

export const modelDaySchema = z.object({
  area: z.string().trim().max(80).optional(),
  theme: z.string().trim().max(80).optional(),
  items: z.array(modelItemSchema).default([]),
});
export type ModelDay = z.infer<typeof modelDaySchema>;

export const modelPlanSchema = z.object({
  title: z.string().trim().min(1).max(120),
  summary: z.string().trim().max(400).default(''),
  days: z.array(modelDaySchema).min(1),
  checks: z.array(z.string().trim().min(1).max(200)).default([]),
});
export type ModelPlan = z.infer<typeof modelPlanSchema>;

/** The stored document. */
export const planItemSchema = modelItemSchema.extend({
  id: z.string().min(1).max(40),
});
export type PlanItem = z.infer<typeof planItemSchema>;

export const planDaySchema = z.object({
  dayNumber: z.number().int().min(1).max(MAX_TRIP_DAYS),
  date: isoDateField,
  area: z.string().max(80).optional(),
  theme: z.string().max(80).optional(),
  items: z.array(planItemSchema).max(MAX_ITEMS_PER_DAY),
});
export type PlanDay = z.infer<typeof planDaySchema>;

export const planDocumentSchema = z.object({
  schemaVersion: z.literal(PLAN_SCHEMA_VERSION),
  title: z.string().min(1).max(120),
  brief: briefSchema,
  summary: z.string().max(400),
  days: z.array(planDaySchema).min(1).max(MAX_TRIP_DAYS),
  checks: z.array(z.string().max(200)).max(MAX_CHECKS),
  generatedAt: z.string(),
  promptVersion: z.number().int(),
});
export type PlanDocument = z.infer<typeof planDocumentSchema>;

export const DEFAULT_CHECK = 'Opening hours and ticket prices: confirm with the venue before you go.';

let idCounter = 0;
function newItemId(): string {
  idCounter = (idCounter + 1) % 1_000_000;
  const random = Math.random().toString(36).slice(2, 8);
  return `itm_${random}${idCounter.toString(36)}`;
}

export interface MaterializeResult {
  plan: PlanDocument;
  /** Titles the plan asked for that could not be kept, for the honest notice. */
  removed: string[];
}

/**
 * Turn the model's fragment into the stored document: real ids, dates from the
 * brief, the right number of days, and costs only in the brief's unit.
 */
export function materializePlan(
  brief: Brief,
  model: ModelPlan,
  options: { now?: Date } = {}
): MaterializeResult {
  const wanted = daysBetween(brief.startDate, brief.endDate);
  const removed: string[] = [];
  const unit = brief.budget?.unit;

  const days: PlanDay[] = [];
  // A place appears once in a trip, so a model that repeats one across days is
  // repaired here rather than left for the traveller to notice.
  const used = new Set<string>();
  for (let index = 0; index < wanted; index += 1) {
    const source = model.days[index];
    const items: PlanItem[] = [];
    for (const item of source?.items ?? []) {
      if (items.length >= MAX_ITEMS_PER_DAY) {
        removed.push(item.title);
        continue;
      }
      const key = titleKey(item.title);
      if (key.length > 0 && used.has(key)) {
        removed.push(item.title);
        continue;
      }
      used.add(key);
      const cost = item.cost && (!unit || item.cost.unit === unit) ? item.cost : undefined;
      items.push({ ...item, id: newItemId(), ...(cost ? { cost } : { cost: undefined }) });
    }
    days.push({
      dayNumber: index + 1,
      date: addDays(brief.startDate, index),
      ...(source?.area ? { area: source.area } : {}),
      ...(source?.theme ? { theme: source.theme } : {}),
      items,
    });
  }

  // Days the model invented beyond the traveller's dates are dropped whole.
  for (const extra of model.days.slice(wanted)) {
    for (const item of extra.items) {removed.push(item.title);}
  }

  const checks = model.checks.slice(0, MAX_CHECKS);
  const plan: PlanDocument = {
    schemaVersion: PLAN_SCHEMA_VERSION,
    title: model.title || `${wanted} days in ${brief.destination}`,
    brief,
    summary: model.summary ?? '',
    days,
    checks: checks.length > 0 ? checks : [DEFAULT_CHECK],
    generatedAt: (options.now ?? new Date()).toISOString(),
    promptVersion: PLAN_PROMPT_VERSION,
  };

  return { plan, removed };
}

export interface PlanTotals {
  unit: BudgetUnit | null;
  estimated: number;
  budget: number | null;
  over: boolean;
}

/** What the plan estimates it costs, in the brief's unit. */
export function planTotals(plan: PlanDocument): PlanTotals {
  const unit = plan.brief.budget?.unit ?? null;
  let estimated = 0;
  for (const day of plan.days) {
    for (const item of day.items) {
      if (unit && item.cost && item.cost.unit === unit) {estimated += item.cost.amount;}
    }
  }
  const budget = plan.brief.budget?.amount ?? null;
  return {
    unit,
    estimated: Math.round(estimated),
    budget,
    over: budget !== null && estimated > budget,
  };
}

/** Every place named in the plan, for duplicate checks in the edit prompts. */
export function allTitles(plan: PlanDocument): string[] {
  return plan.days.flatMap((day) => day.items.map((item) => item.title));
}
