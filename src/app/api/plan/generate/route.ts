// PATH: src/app/api/plan/generate/route.ts
// One brief in, one plan out. Public like /api/ai/travel (a visitor can build a
// plan before signing in), rate limited, and every failure is a named reason
// the screen can say out loud.

import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { z } from 'zod';
import { authOptions } from '@/lib/auth/options';
import { prisma } from '@/lib/db';
import { logger } from '@/lib/logger';
import { captureMessage } from '@/lib/monitoring/sentry';
import { checkRateLimit } from '@/lib/rate-limit';
import { chargeAiBudget } from '@/lib/ai/daily-ceiling';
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

  // The same shared daily ceiling as /api/ai/travel: a plan costs up to 3000
  // output tokens on the owner's key, and 8 an hour per IP is no bound at all
  // when the IP rotates. Refused before any provider work, and it says what it
  // is rather than reading like an outage.
  const budget = await chargeAiBudget('plan');
  if (!budget.allowed) {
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

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'invalid_brief', issues: parsed.error.issues.slice(0, 6) },
      { status: 400 }
    );
  }
  const { brief, requestId, language, timezone } = parsed.data;

  if (!aiConfigured()) {
    return NextResponse.json({ error: 'ai_unavailable' }, { status: 503 });
  }

  const cached = recall<GenerateResponse>(requestId);
  if (cached) {return NextResponse.json(cached);}

  let userId: string | null = null;
  try {
    const session = await getServerSession(authOptions);
    userId = session?.user?.id ?? null;
  } catch {
    userId = null;
  }

  if (userId) {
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
  }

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
  if (userId) {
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
  }

  const payload: GenerateResponse = {
    plan: result.plan,
    tripId,
    saved: Boolean(tripId),
    removed: result.removed,
  };
  remember(requestId, payload);
  return NextResponse.json(payload);
}
