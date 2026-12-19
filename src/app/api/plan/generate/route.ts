// PATH: src/app/api/plan/generate/route.ts
// One brief in, one plan out. Signed in, like /api/ai/travel: a plan spends the
// owner's provider key (up to 3000 output tokens), so a visitor signs in with Pi
// first. Every failure is a named reason the screen can say out loud.

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getSession } from '@/lib/auth/session';
import { prisma } from '@/lib/db';
import { logger } from '@/lib/logger';
import { captureMessage } from '@/lib/monitoring/sentry';
import { checkRateLimit } from '@/lib/rate-limit';
import {
  chargeAiBudget,
  chargeAiUserBudget,
  refundAiBudget,
  refundAiUserBudget,
} from '@/lib/ai/daily-ceiling';
import { todayIn } from '@/lib/ai/travel-prompt';
import { briefSchema, daysBetween, type PlanDocument } from '@/lib/plan/schema';
import { FAILURE_STATUS, aiConfigured, generatePlan } from '@/lib/plan/generate';
import { PLAN_WINDOW_MS, quotaState } from '@/lib/plan/quota';
import { recall, remember } from '@/lib/plan/dedupe';

export const dynamic = 'force-dynamic';

const bodySchema = z.object({
  brief: briefSchema,
  requestId: z.string().min(6).max(64),
  language: z.string().max(30).optional(),
  timezone: z.string().max(64).optional(),
});

export interface GenerateResponse {
  plan: PlanDocument;
  tripId: string | null;
  saved: boolean;
  removed: string[];
}

export async function POST(request: NextRequest) {
  const limited = await checkRateLimit(request, 'plan');
  if (limited) {return limited;}

  // Order matters, and it is the order /api/ai/travel uses after #19: a request
  // that cannot run must not touch the day's budget.
  //
  // The body is validated first. This route used to charge the shared ceiling
  // at line 44 and read the body at line 62, so ~67 anonymous POSTs with an
  // empty body could spend the whole day (200,000 output tokens) without one
  // provider call, and every real traveller then got 429 until UTC midnight.
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'invalid_brief', issues: parsed.error.issues.slice(0, 6) },
      { status: 400 }
    );
  }
  const { brief, requestId, language, timezone } = parsed.data;

  // Then the caller. This route spends the owner's provider key, so it is for
  // signed-in people only, exactly like /api/ai/travel. A visitor signs in with
  // Pi and comes back; the page says so and links to the sign-in screen.
  const session = await getSession().catch(() => null);
  const userId = session?.user?.id;
  if (!userId) {
    return NextResponse.json(
      {
        error: 'sign_in_required',
        message: 'Sign in with Pi to build a plan.',
      },
      { status: 401 }
    );
  }

  // Then the free answer. A retry of the same brief gets the plan already built
  // and never reaches a provider, so it is not charged. This lookup used to run
  // after the charge, and a cached plan was billed 3000 tokens for nothing.
  const cached = recall<GenerateResponse>(requestId);
  if (cached) {return NextResponse.json(cached);}

  if (!aiConfigured()) {
    return NextResponse.json({ error: 'ai_unavailable' }, { status: 503 });
  }

  // The free tier: five saved plans in a rolling 24 hours. It is a count of
  // saved trips, not a token ceiling, it costs nothing to read, and it runs
  // before the charge so a refusal here never touches the day's budget.
  try {
    const since = new Date(Date.now() - PLAN_WINDOW_MS);
    const recent = await prisma.trip.findMany({
      where: { userId, createdAt: { gte: since }, status: 'active' },
      select: { createdAt: true },
      orderBy: { createdAt: 'asc' },
      take: 50,
    });
    const quota = quotaState(recent.map((trip) => trip.createdAt));
    if (quota.remaining === 0) {
      return NextResponse.json(
        { error: 'rate_limited', resetAt: quota.resetAt?.toISOString() ?? null, limit: quota.limit },
        { status: 429, headers: quota.resetAt ? { 'Retry-After': String(Math.max(1, Math.round((quota.resetAt.getTime() - Date.now()) / 1000))) } : undefined }
      );
    }
  } catch {
    // A quota read that fails must not stop a traveller from planning.
    logger.warn('[plan/generate] quota check skipped');
  }

  // Only now is anything charged: the shared day first, then this person's
  // share of it. Both fail closed, and both are given back below if this
  // request ends without a plan.
  const budget = await chargeAiBudget('plan');
  if (!budget.allowed) {
    await refundAiBudget('plan');
    return NextResponse.json(
      {
        error: 'ai_budget_exhausted',
        message: `The app's daily AI budget (${budget.ceiling} output tokens) is used up. It resets at ${budget.resetAt.toISOString()}. This is a spending cap, not an outage.`,
        resetAt: budget.resetAt.toISOString(),
        limit: budget.ceiling,
      },
      {
        status: 429,
        headers: {
          'Retry-After': String(Math.max(1, Math.ceil((budget.resetAt.getTime() - Date.now()) / 1000))),
        },
      }
    );
  }

  // A second ceiling, per person, so one account cannot spend the shared day on
  // its own. This request never ran, so both charges it took go back.
  const userBudget = await chargeAiUserBudget('plan', userId);
  if (!userBudget.allowed) {
    await refundAiBudget('plan');
    await refundAiUserBudget('plan', userId);
    return NextResponse.json(
      {
        error: 'ai_user_budget_exhausted',
        message: `Your daily AI budget (${userBudget.ceiling} output tokens) is used up. It resets at ${userBudget.resetAt.toISOString()}; the shared budget is untouched.`,
        resetAt: userBudget.resetAt.toISOString(),
        limit: userBudget.ceiling,
      },
      {
        status: 429,
        headers: {
          'Retry-After': String(Math.max(1, Math.ceil((userBudget.resetAt.getTime() - Date.now()) / 1000))),
        },
      }
    );
  }

  // Both charges are held from here. Anything that ends this request without a
  // plan gives them back, so a refusal never costs the day's budget.
  let keepsCharge = false;

  try {
    const resolvedTimezone =
      (request.headers.get('x-vercel-ip-timezone') || timezone || 'UTC').slice(0, 64);
    const dayCount = daysBetween(brief.startDate, brief.endDate);

    const result = await generatePlan({
      brief,
      today: todayIn(resolvedTimezone),
      timezone: resolvedTimezone,
      language: language || 'English',
      dayCount,
    });

    if (!result.ok) {
      logger.error(`[plan/generate] ${result.reason}: ${result.detail ?? ''}`);
      captureMessage(`Logy planner: ${result.reason}`, 'error');
      return NextResponse.json(
        { error: result.reason, ref: requestId.slice(0, 4) },
        { status: FAILURE_STATUS[result.reason] }
      );
    }

    let tripId: string | null = null;
    try {
      const trip = await prisma.trip.create({
        data: {
          userId,
          title: result.plan.title,
          destination: brief.destination,
          startDate: new Date(`${brief.startDate}T00:00:00Z`),
          endDate: new Date(`${brief.endDate}T00:00:00Z`),
          travellers: brief.travellers,
          budgetAmount: brief.budget?.amount ?? null,
          budgetUnit: brief.budget?.unit ?? null,
          plan: result.plan as unknown as object,
        },
        select: { id: true },
      });
      tripId = trip.id;
    } catch (error) {
      // The plan is still shown. Saying it was saved when it was not would be
      // the one thing this app must not do.
      logger.error('[plan/generate] could not save the trip');
      logger.error(error);
    }

    const payload: GenerateResponse = {
      plan: result.plan,
      tripId,
      saved: Boolean(tripId),
      removed: result.removed,
    };
    keepsCharge = true;
    remember(requestId, payload);
    return NextResponse.json(payload);
  } finally {
    // Refused after the charge: no plan was produced, so the day's budget and
    // the person's are both put back. This covers the 503/504/502 the generator
    // reports, and anything thrown in between.
    if (!keepsCharge) {
      await refundAiBudget('plan');
      await refundAiUserBudget('plan', userId);
    }
  }
}
