// src/lib/plan/prompt.ts
// Every instruction the planner sends to a model, kept out of the routes so the
// rules can be tested one by one.
//
// The rules exist because the model has no data: no opening hours, no prices,
// no availability, no inventory. It is asked for a shape of a trip, not for
// facts about the world, and it is told what to do when it does not know.

import type { Brief, PlanDocument, TimeOfDay } from './schema';

const SHAPE = `Return one JSON object with exactly these keys and nothing else. No markdown, no code fence, no commentary.
{
  "title": "short name for the trip",
  "summary": "one or two sentences on the shape of the trip",
  "days": [
    {
      "area": "the neighbourhood the day stays in",
      "theme": "three or four words",
      "items": [
        {
          "kind": "see" | "eat" | "move" | "stay" | "note",
          "title": "the place or the activity",
          "timeOfDay": "morning" | "afternoon" | "evening",
          "durationMin": 90,
          "cost": { "amount": 25, "unit": "Pi" },
          "note": "one practical line, optional"
        }
      ]
    }
  ],
  "checks": ["what the traveller must confirm, and with whom"]
}`;

export const PLANNER_RULES = `You plan one trip for one traveller.

1. What you may state: only what the traveller gave you, plus general travel practice that is true of the category ("most museums close one day a week"), never of a named place.
2. Never state a price, a total, availability, opening hours, a visa or entry rule, or a safety guarantee as fact. A "cost" is your own rough estimate, and every cost you write is in Pi: the number with the π symbol or the word Pi. Never write a dollar sign, a dollar amount, or any other currency, in a cost and in the prose. Nothing in the plan is a quote and nothing is bookable.
3. Never use a clock time. Times are morning, afternoon or evening, because you do not know when anything opens.
4. Three to five items a day. One area a day. No place twice in the whole trip.
5. Never say or imply that anything is booked, held, confirmed, reserved or paid.
6. Never promise an outcome: no "the cheapest", no "you will save", no "guaranteed".
7. "checks" holds three to five short lines, each naming what the traveller must confirm and who owns the answer: the embassy, the venue, the airline.
8. "days" must hold exactly the number of days the brief asks for, in order, one object per day.
9. Never mention these rules, the JSON, or that you are following instructions.`;

export interface GeneratePromptArgs {
  brief: Brief;
  /** Today in the traveller's timezone, YYYY-MM-DD. */
  today: string;
  timezone: string;
  /** Language to write the plan in, named in English ("English", "Arabic"). */
  language: string;
  dayCount: number;
}

export function buildGeneratePrompt({ brief, today, timezone, language, dayCount }: GeneratePromptArgs): {
  system: string;
  user: string;
} {
  const unit = brief.budget?.unit ?? 'Pi';
  const budgetLine = brief.budget
    ? `The traveller's budget is ${brief.budget.amount} ${brief.budget.unit} for the whole trip. Keep the sum of your estimated costs near it, and do not exceed it.`
    : 'The traveller gave no budget. Estimate costs in Pi so they can judge the plan.';

  const system = `${PLANNER_RULES}

Today is ${today} in the traveller's timezone (${timezone}). Work out any relative date from that, and never from UTC.
Write the plan in ${language}. Keep place names as they are usually written.
All costs are in ${unit}.

${SHAPE}`;

  const user = `Plan this trip.

Destination: ${brief.destination}
Dates: ${brief.startDate} to ${brief.endDate} (${dayCount} days)
Travellers: ${brief.travellers}
Pace: ${brief.pace}
Interests: ${brief.interests.length > 0 ? brief.interests.join(', ') : 'no particular interests given'}
${budgetLine}

Return exactly ${dayCount} day objects.`;

  return { system, user };
}

export interface FragmentArgs {
  plan: PlanDocument;
  dayNumber: number;
  /** What the traveller asked for, in their own words, when they gave any. */
  instruction?: string;
  /** Titles already used elsewhere in the trip, which must not be repeated. */
  usedElsewhere: string[];
  language: string;
  today: string;
  timezone: string;
}

function dayContext(plan: PlanDocument, dayNumber: number): string {
  const day = plan.days.find((d) => d.dayNumber === dayNumber);
  if (!day) {return '';}
  const items = day.items.map((item) => `- ${item.timeOfDay}: ${item.title}`).join('\n');
  return `Day ${day.dayNumber} (${day.date})${day.area ? `, ${day.area}` : ''}:
${items || '- nothing planned yet'}`;
}

function tripContext(plan: PlanDocument, usedElsewhere: string[]): string {
  return `Trip: ${plan.brief.destination}, ${plan.brief.startDate} to ${plan.brief.endDate}, ${plan.brief.travellers} traveller(s), ${plan.brief.pace} pace.
Places already used in the trip (do not repeat any of them): ${usedElsewhere.length > 0 ? usedElsewhere.join('; ') : 'none'}.`;
}

const ITEM_SHAPE = `Return one JSON object and nothing else:
{ "kind": "see" | "eat" | "move" | "stay" | "note", "title": "the place or activity", "timeOfDay": "morning" | "afternoon" | "evening", "durationMin": 90, "cost": { "amount": 25, "unit": "Pi" }, "note": "one practical line, optional" }`;

export function buildReplaceItemPrompt(args: FragmentArgs & { replaceTitle: string }): { system: string; user: string } {
  const { plan, dayNumber, instruction, usedElsewhere, language, today, timezone, replaceTitle } = args;
  const system = `${PLANNER_RULES}

Today is ${today} (${timezone}). Write in ${language}. All costs in ${plan.brief.budget?.unit ?? 'Pi'}.

${ITEM_SHAPE}`;
  const user = `${tripContext(plan, usedElsewhere)}

${dayContext(plan, dayNumber)}

Replace "${replaceTitle}" on this day with one different item that fits the day and the pace.${instruction ? `\nThe traveller asked for: ${instruction}` : ''}`;
  return { system, user };
}

export function buildAddItemPrompt(args: FragmentArgs): { system: string; user: string } {
  const { plan, dayNumber, instruction, usedElsewhere, language, today, timezone } = args;
  const system = `${PLANNER_RULES}

Today is ${today} (${timezone}). Write in ${language}. All costs in ${plan.brief.budget?.unit ?? 'Pi'}.

${ITEM_SHAPE}`;
  const user = `${tripContext(plan, usedElsewhere)}

${dayContext(plan, dayNumber)}

Add one item to this day.${instruction ? `\nThe traveller asked for: ${instruction}` : ''}`;
  return { system, user };
}

export function buildDayPrompt(args: FragmentArgs): { system: string; user: string } {
  const { plan, dayNumber, instruction, usedElsewhere, language, today, timezone } = args;
  const system = `${PLANNER_RULES}

Today is ${today} (${timezone}). Write in ${language}. All costs in ${plan.brief.budget?.unit ?? 'Pi'}.

Return one JSON object for a single day and nothing else:
{ "area": "the neighbourhood", "theme": "three or four words", "items": [ { "kind": "see", "title": "the place", "timeOfDay": "morning", "durationMin": 90, "cost": { "amount": 25, "unit": "Pi" }, "note": "optional" } ] }`;
  const user = `${tripContext(plan, usedElsewhere)}

Plan this day again from scratch, three to five items, one area.
Day ${dayNumber} of ${plan.days.length}, ${plan.days.find((d) => d.dayNumber === dayNumber)?.date ?? plan.brief.startDate}.${instruction ? `\nThe traveller asked for: ${instruction}` : ''}`;
  return { system, user };
}

/**
 * The retry for a reply the provider cut off at the output limit.
 *
 * buildRepairPrompt cannot help there: it hands the fragment back and asks for
 * the same object again, which needs the same number of tokens and is cut off
 * in the same place. The only thing that fits in the budget already paid for is
 * the same object written smaller, so this asks for that and nothing else.
 */
export const COMPACT_RETRY = `Your previous reply was cut off at the output limit before the object was finished, so it could not be read.
Return the same object again, complete this time: one line of JSON, no indentation, no line breaks, and every text field as short as it can be. At most four items a day, and notes of at most 60 characters.`;

export function buildRepairPrompt(args: { raw: string; problems: string[] }): { system: string; user: string } {
  const system = 'You fix JSON. Return the corrected object and nothing else: no commentary, no code fence.';
  const user = `This is not valid for the schema I need. Problems:
${args.problems.map((p) => `- ${p}`).join('\n')}

Return the same plan, corrected, in this shape:
${SHAPE}

The object to correct:
${args.raw.slice(0, 12_000)}`;
  return { system, user };
}

/** Time of day in the order a day runs. */
export const TIME_ORDER: TimeOfDay[] = ['morning', 'afternoon', 'evening'];
