// PATH: src/app/api/plan/save/route.ts
// Claim a plan that was built before signing in. The document is validated
// again here: it came from the browser, so it is not trusted.

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getSession } from '@/lib/auth/session';
import { prisma } from '@/lib/db';
import { logger } from '@/lib/logger';
import { safeError } from '@/lib/log-redact';
import { checkRateLimit } from '@/lib/rate-limit';
import { planDocumentSchema } from '@/lib/plan/schema';

export const dynamic = 'force-dynamic';

const bodySchema = z.object({ plan: planDocumentSchema });

export async function POST(request: NextRequest) {
  const limited = await checkRateLimit(request, 'search');
  if (limited) {return limited;}

  try {
    // getSession can read the database, so it lives inside the try: a
    // database outage answers JSON 500 instead of a non-JSON crash.
    const session = await getSession();
    const userId = session?.user?.id;
    if (!userId) {return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });}

    const parsed = bodySchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: 'invalid_plan' }, { status: 400 });
    }
    const { plan } = parsed.data;

    const trip = await prisma.trip.create({
      data: {
        userId,
        title: plan.title,
        destination: plan.brief.destination,
        startDate: new Date(`${plan.brief.startDate}T00:00:00Z`),
        endDate: new Date(`${plan.brief.endDate}T00:00:00Z`),
        travellers: plan.brief.travellers,
        budgetAmount: plan.brief.budget?.amount ?? null,
        budgetUnit: plan.brief.budget?.unit ?? null,
        plan: plan as unknown as object,
      },
      select: { id: true },
    });
    return NextResponse.json({ tripId: trip.id });
  } catch (error) {
    logger.error('[plan/save] could not save the plan');
    logger.error(safeError(error));
    return NextResponse.json({ error: 'save_failed' }, { status: 500 });
  }
}
