// PATH: src/app/api/plan/list/route.ts
// The traveller's own plans, newest first. Only the columns the list draws, so
// the Plan tab never parses a plan document to show a card.

import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth/options';
import { prisma } from '@/lib/db';
import { logger } from '@/lib/logger';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    // getServerSession can read the database, so it lives inside the try: a
    // database outage answers JSON 500 instead of a non-JSON crash.
    const session = await getServerSession(authOptions);
    const userId = session?.user?.id;
    if (!userId) {return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });}

    const trips = await prisma.trip.findMany({
      where: { userId, status: 'active' },
      orderBy: { updatedAt: 'desc' },
      take: 50,
      select: {
        id: true,
        title: true,
        destination: true,
        startDate: true,
        endDate: true,
        travellers: true,
        budgetAmount: true,
        budgetUnit: true,
        shareEnabled: true,
        shareToken: true,
        updatedAt: true,
      },
    });
    return NextResponse.json({
      trips: trips.map((trip) => ({
        ...trip,
        startDate: trip.startDate.toISOString().slice(0, 10),
        endDate: trip.endDate.toISOString().slice(0, 10),
        updatedAt: trip.updatedAt.toISOString(),
        // The token is only for the owner, and only when sharing is on.
        shareToken: trip.shareEnabled ? trip.shareToken : null,
      })),
    });
  } catch (error) {
    logger.error('[plan/list] could not read trips');
    logger.error(error);
    return NextResponse.json({ error: 'load_failed' }, { status: 500 });
  }
}
