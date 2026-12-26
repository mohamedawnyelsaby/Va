// PATH: src/app/api/plan/[id]/edit/route.ts
// One change at a time, applied to the plan that is already saved.
//
// Nothing the traveller did not touch is regenerated: four of the six edits
// never call a model at all, and the two that do are scoped to a single item
// or a single day. An untouched day cannot change here.

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getSession } from '@/lib/auth/session';
import { prisma } from '@/lib/db';
import { logger } from '@/lib/logger';
import { safeError } from '@/lib/log-redact';
import { checkRateLimit } from '@/lib/rate-limit';
import { todayIn } from '@/lib/ai/travel-prompt';
import { FAILURE_STATUS, generateAddedItem, generateDay, generateReplacementItem } from '@/lib/plan/generate';
import {
  addItem,
  editOpSchema,
  findItem,
  moveItem,
  removeItem,
  replaceDay,
  replaceItem,
  setBudget,
  setDates,
  setItemTime,
  type EditFailure,
} from '@/lib/plan/edit';
import { allTitles, planDocumentSchema, type PlanDocument } from '@/lib/plan/schema';

export const dynamic = 'force-dynamic';

const metaSchema = z.object({
  language: z.string().max(30).optional(),
  timezone: z.string().max(64).optional(),
});

const FAILURE_HTTP: Record<EditFailure, number> = {
  not_found: 404,
  duplicate_item: 409,
  day_full: 409,
  out_of_range: 422,
  invalid: 422,
};

interface Params {
  params: Promise<{ id: string }>;
}

export async function POST(request: NextRequest, { params }: Params) {
  const limited = await checkRateLimit(request, 'ai');
  if (limited) {return limited;}

  const session = await getSession();
  const userId = session?.user?.id;
  if (!userId) {return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });}

  const { id } = await params;
  const raw = await request.json().catch(() => null);
  const op = editOpSchema.safeParse(raw);
  if (!op.success) {
    return NextResponse.json({ error: 'op_invalid', issues: op.error.issues.slice(0, 5) }, { status: 422 });
  }
  const meta = metaSchema.safeParse(raw);
  const edit = op.data;

  let trip;
  try {
    trip = await prisma.trip.findFirst({
      where: { id, userId, status: 'active' },
      // planVersion is read here, before any model call, so the save below can
      // prove the plan it is writing is still the plan it started from.
      select: { id: true, plan: true, planVersion: true },
    });
  } catch (error) {
    logger.error('[plan/edit] could not read the trip');
    logger.error(safeError(error));
    return NextResponse.json({ error: 'load_failed' }, { status: 500 });
  }
  if (!trip) {return NextResponse.json({ error: 'not_found' }, { status: 404 });}

  const stored = planDocumentSchema.safeParse(trip.plan as unknown as PlanDocument);
  if (!stored.success) {
    // A stored plan that no longer matches the schema is not something to
    // guess at. Say so instead of rendering or editing half of it.
    logger.error('[plan/edit] stored plan does not match the schema');
    return NextResponse.json({ error: 'invalid_plan' }, { status: 422 });
  }
  let plan: PlanDocument = stored.data;

  const timezone = (
    request.headers.get('x-vercel-ip-timezone') ||
    (meta.success ? meta.data.timezone : undefined) ||
    'UTC'
  ).slice(0, 64);
  const language = (meta.success ? meta.data.language : undefined) || 'English';
  const today = todayIn(timezone);

  let droppedDays: number[] | undefined;

  switch (edit.op) {
    case 'item.remove': {
      const result = removeItem(plan, edit.itemId);
      if (!result.ok) {return fail(result.code);}
      plan = result.plan;
      break;
    }
    case 'item.time': {
      const result = setItemTime(plan, edit.itemId, edit.timeOfDay);
      if (!result.ok) {return fail(result.code);}
      plan = result.plan;
      break;
    }
    case 'item.move': {
      const result = moveItem(plan, edit.itemId, edit.toDayNumber);
      if (!result.ok) {return fail(result.code, result.detail);}
      plan = result.plan;
      break;
    }
    case 'trip.dates': {
      const result = setDates(plan, edit.startDate, edit.endDate);
      if (!result.ok) {return fail(result.code, result.detail);}
      plan = result.plan;
      droppedDays = result.droppedDays;
      break;
    }
    case 'trip.budget': {
      const result = setBudget(plan, edit.amount, edit.unit);
      if (!result.ok) {return fail(result.code);}
      plan = result.plan;
      break;
    }
    case 'item.replace': {
      const found = findItem(plan, edit.itemId);
      if (!found) {return fail('not_found');}
      const usedElsewhere = allTitles(plan).filter((title) => title !== found.item.title);
      const generated = await generateReplacementItem({
        plan,
        dayNumber: found.day.dayNumber,
        replaceTitle: found.item.title,
        instruction: edit.instruction,
        usedElsewhere,
        language,
        today,
        timezone,
      });
      if (!generated.ok || !generated.value) {
        return NextResponse.json(
          { error: generated.reason ?? 'ai_malformed' },
          { status: FAILURE_STATUS[generated.reason ?? 'ai_malformed'] }
        );
      }
      const result = replaceItem(plan, edit.itemId, generated.value);
      if (!result.ok) {return fail(result.code, result.detail);}
      plan = result.plan;
      break;
    }
    case 'item.add': {
      const day = plan.days.find((candidate) => candidate.dayNumber === edit.dayNumber);
      if (!day) {return fail('out_of_range');}
      const generated = await generateAddedItem({
        plan,
        dayNumber: edit.dayNumber,
        instruction: edit.instruction,
        usedElsewhere: allTitles(plan),
        language,
        today,
        timezone,
      });
      if (!generated.ok || !generated.value) {
        return NextResponse.json(
          { error: generated.reason ?? 'ai_malformed' },
          { status: FAILURE_STATUS[generated.reason ?? 'ai_malformed'] }
        );
      }
      const result = addItem(plan, edit.dayNumber, generated.value);
      if (!result.ok) {return fail(result.code, result.detail);}
      plan = result.plan;
      break;
    }
    case 'day.regenerate': {
      const day = plan.days.find((candidate) => candidate.dayNumber === edit.dayNumber);
      if (!day) {return fail('out_of_range');}
      const usedElsewhere = plan.days
        .filter((candidate) => candidate.dayNumber !== edit.dayNumber)
        .flatMap((candidate) => candidate.items.map((item) => item.title));
      const generated = await generateDay({
        plan,
        dayNumber: edit.dayNumber,
        instruction: edit.instruction,
        usedElsewhere,
        language,
        today,
        timezone,
      });
      if (!generated.ok || !generated.value) {
        return NextResponse.json(
          { error: generated.reason ?? 'ai_malformed' },
          { status: FAILURE_STATUS[generated.reason ?? 'ai_malformed'] }
        );
      }
      const result = replaceDay(plan, edit.dayNumber, generated.value);
      if (!result.ok) {return fail(result.code);}
      plan = result.plan;
      break;
    }
  }

  // Compare-and-set on planVersion. Everything above ran on the plan read
  // before the model call, so another save may have landed in that window. A
  // plain update({ where: { id } }) always matches and would overwrite it with
  // no error and no trace. updateMany with the version in its WHERE clause
  // either matches the row that was read or matches nothing, and a non-match
  // is the lost update reported instead of performed.
  try {
    const saved = await prisma.trip.updateMany({
      where: { id: trip.id, planVersion: trip.planVersion },
      data: {
        plan: plan as unknown as object,
        title: plan.title,
        planVersion: { increment: 1 },
      },
    });
    if (saved.count === 0) {
      // 409 Conflict: the request was well formed, the row it named is still
      // there, and the state it was editing has moved on. The client can
      // re-read the plan and reapply the edit.
      logger.warn('[plan/edit] the plan changed while the edit was being made');
      return NextResponse.json({ error: 'version_conflict' }, { status: 409 });
    }
  } catch (error) {
    logger.error('[plan/edit] could not save the plan');
    logger.error(safeError(error));
    return NextResponse.json({ error: 'save_failed' }, { status: 500 });
  }

  return NextResponse.json({ plan, droppedDays });

  function fail(code: EditFailure, detail?: string) {
    return NextResponse.json({ error: code, detail }, { status: FAILURE_HTTP[code] });
  }
}
