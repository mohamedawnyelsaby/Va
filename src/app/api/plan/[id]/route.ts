// PATH: src/app/api/plan/[id]/route.ts
// Rename a plan, turn its share link on or off, and archive it. Owner only.

import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { z } from 'zod';
import { authOptions } from '@/lib/auth/options';
import { prisma } from '@/lib/db';
import { logger } from '@/lib/logger';
import { checkRateLimit } from '@/lib/rate-limit';
import { isShareToken, newShareToken } from '@/lib/plan/share';
import { planDocumentSchema, type PlanDocument } from '@/lib/plan/schema';

export const dynamic = 'force-dynamic';

const patchSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  shareEnabled: z.boolean().optional(),
});

interface Params {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: NextRequest, { params }: Params) {
  const limited = await checkRateLimit(request, 'search');
  if (limited) {return limited;}

  try {
    // getServerSession can read the database, so it lives inside the try: a
    // database outage answers JSON 500 instead of a non-JSON crash.
    const session = await getServerSession(authOptions);
    const userId = session?.user?.id;
    if (!userId) {return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });}

    const { id } = await params;
    const parsed = patchSchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {return NextResponse.json({ error: 'invalid' }, { status: 400 });}

    const trip = await prisma.trip.findFirst({
      where: { id, userId, status: 'active' },
      select: { id: true, plan: true, shareToken: true },
    });
    if (!trip) {return NextResponse.json({ error: 'not_found' }, { status: 404 });}

    const data: Record<string, unknown> = {};
    if (parsed.data.title !== undefined) {
      data.title = parsed.data.title;
      // Keep the stored document and the row in step: the trip's title is the
      // plan's title, so the page and the list can never disagree.
      const plan = planDocumentSchema.safeParse(trip.plan as unknown as PlanDocument);
      if (plan.success) {data.plan = { ...plan.data, title: parsed.data.title };}
    }
    if (parsed.data.shareEnabled !== undefined) {
      data.shareEnabled = parsed.data.shareEnabled;
      const token = isShareToken(trip.shareToken ?? '') ? trip.shareToken : newShareToken();
      data.shareToken = token;
    }

    const updated = await prisma.trip.update({
      where: { id: trip.id },
      data,
      select: { id: true, title: true, shareEnabled: true, shareToken: true },
    });
    return NextResponse.json({ trip: updated });
  } catch (error) {
    logger.error('[plan/:id] could not update the trip');
    logger.error(error);
    return NextResponse.json({ error: 'update_failed' }, { status: 500 });
  }
}

/** Deleting a plan archives it: it leaves the list, nothing else changes. */
export async function DELETE(request: NextRequest, { params }: Params) {
  try {
    // getServerSession can read the database, so it lives inside the try: a
    // database outage answers JSON 500 instead of a non-JSON crash.
    const session = await getServerSession(authOptions);
    const userId = session?.user?.id;
    if (!userId) {return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });}

    const { id } = await params;
    const trip = await prisma.trip.findFirst({
      where: { id, userId, status: 'active' },
      select: { id: true },
    });
    if (!trip) {return NextResponse.json({ error: 'not_found' }, { status: 404 });}
    await prisma.trip.update({
      where: { id: trip.id },
      data: { status: 'archived', shareEnabled: false },
    });
    return NextResponse.json({ archived: true });
  } catch (error) {
    logger.error('[plan/:id] could not archive the trip');
    logger.error(error);
    return NextResponse.json({ error: 'archive_failed' }, { status: 500 });
  }
}
