// PATH: src/app/api/plan/status/route.ts
// Asked before the form is drawn, so a traveller never spends a submit finding
// out that the planner is off. Public: it answers for a signed-out visitor too.

import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth/options';
import { prisma } from '@/lib/db';
import { aiConfigured } from '@/lib/plan/generate';
import { PLAN_LIMIT_PER_DAY, PLAN_WINDOW_MS, quotaState } from '@/lib/plan/quota';
import { logger } from '@/lib/logger';

export const dynamic = 'force-dynamic';

export async function GET() {
  const available = aiConfigured();
  let signedIn = false;
  let used = 0;
  let resetAt: string | null = null;

  try {
    const session = await getServerSession(authOptions);
    const userId = session?.user?.id;
    signedIn = Boolean(userId);
    if (userId) {
      const since = new Date(Date.now() - PLAN_WINDOW_MS);
      const trips = await prisma.trip.findMany({
        where: { userId, createdAt: { gte: since }, status: 'active' },
        select: { createdAt: true },
        orderBy: { createdAt: 'asc' },
        take: 50,
      });
      const quota = quotaState(trips.map((trip) => trip.createdAt));
      used = quota.used;
      resetAt = quota.resetAt?.toISOString() ?? null;
    }
  } catch (error) {
    // No database, or a session that cannot be read: still answer whether the
    // planner itself is on, because that is what the button depends on.
    logger.warn('[plan/status] could not read the session or the quota');
    logger.error(error);
  }

  return NextResponse.json({
    available,
    reason: available ? undefined : 'no_key',
    signedIn,
    used,
    limit: PLAN_LIMIT_PER_DAY,
    resetAt,
  });
}
