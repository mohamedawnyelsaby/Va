// src/lib/plan/display.ts
//
// Every amount a traveller reads in a plan is in Pi. This is the one place the
// planner turns a stored number into the text on the screen, so no unit code
// and no fiat symbol can reach the page from a plan document.
//
// A plan stores what the model estimated: `{ amount, unit }`. Plans created
// before the planner asked for Pi carry a fiat unit, and those are converted
// here with the same PI_PER_<CUR> rates the server charges with
// (src/lib/utils.ts, bridged from src/lib/pricing.ts by next.config.mjs), so a
// converted figure cannot drift from the number a booking would take. The unit
// itself is never printed.

import { formatCurrency, toPiDisplay } from '@/lib/utils';
import type { PlanDocument } from './schema';

/** The only unit the planner shows. */
export const PLAN_UNIT = 'Pi';

/**
 * Formats an amount for the screen. A missing rate answers "π —", the same
 * thing a hotel card shows, rather than falling back to a fiat figure.
 */
export function planAmount(amount: number, unit?: string | null): string {
  return formatCurrency(Number.isFinite(amount) ? amount : 0, unit ?? PLAN_UNIT);
}

export interface PlanPiTotals {
  /** The sum of every item's cost, in Pi. */
  estimated: number;
  /** The traveller's budget in Pi, when they set one. */
  budget: number | null;
  over: boolean;
}

/**
 * The plan's cost, in Pi, over every item that carries one.
 *
 * planTotals() in schema.ts sums only items whose unit matches the brief, which
 * is right for a plan that has a budget but leaves a plan without one summing
 * to nothing while its items still show figures. This sums what is actually on
 * the page, converted to Pi, so the total and the items always agree.
 */
export function planPiTotals(plan: PlanDocument): PlanPiTotals {
  let estimated = 0;
  for (const day of plan.days) {
    for (const item of day.items) {
      if (!item.cost) {continue;}
      const pi = toPiDisplay(item.cost.amount, item.cost.unit);
      if (pi !== null && Number.isFinite(pi)) {estimated += pi;}
    }
  }
  const budgetPi = plan.brief.budget ? toPiDisplay(plan.brief.budget.amount, plan.brief.budget.unit) : null;
  const budget = budgetPi !== null && Number.isFinite(budgetPi) ? Math.round(budgetPi * 100) / 100 : null;
  const total = Math.round(estimated * 100) / 100;
  return { estimated: total, budget, over: budget !== null && total > budget };
}
