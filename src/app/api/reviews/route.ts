// PATH: src/app/api/reviews/route.ts
import { NextRequest, NextResponse } from 'next/server';

/** The table each review type recomputes. A literal map: never from the request. */
const RATING_TABLE = {
  hotel: 'Hotel',
  attraction: 'Attraction',
  restaurant: 'Restaurant',
} as const;
import { safeError } from '@/lib/log-redact';
import { getSession } from '@/lib/auth/session';
import { prisma, TX_MAX_WAIT_MS, TX_TIMEOUT_MS } from '@/lib/db';
import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { parsePagination, isUniqueViolation } from '@/lib/api-utils';
import { checkRateLimit } from '@/lib/rate-limit';

const createReviewSchema = z.object({
  itemId:   z.string().min(1).max(64),
  itemType: z.enum(['hotel', 'attraction', 'restaurant']),
  rating:   z.number().int().min(1).max(5),
  title:    z.string().max(100).optional(),
  comment:  z.string().min(10).max(2000),
});

export async function POST(request: NextRequest) {
  // FIX: review creation had no rate limiting — a signed-in account could
  // otherwise flood any hotel/attraction/restaurant with reviews.
  const limited = await checkRateLimit(request, 'search');
  if (limited) {return limited;}

  try {
    const session = await getSession();

    // ✅ FIX: guest reviews previously all shared a single hardcoded
    // 'guest@pi.network' account. That meant every anonymous visitor was
    // treated as the SAME user, so once any guest reviewed an item, the
    // "already reviewed" check below blocked every other guest from ever
    // reviewing that same item again — and gave zero real spam protection
    // or traceability. Reviews now require a real, authenticated session.
    const userId = session?.user?.id;
    if (!userId) {
      return NextResponse.json(
        { error: 'You must be signed in to leave a review' },
        { status: 401 }
      );
    }

    const body = await request.json().catch(() => null);
    const data = createReviewSchema.parse(body);

    // The reviewed item must exist (previously a review for a non-existent
    // item was saved, and then the rating update threw -> 500 + orphan row).
    const model =
      data.itemType === 'hotel' ? prisma.hotel
      : data.itemType === 'attraction' ? prisma.attraction
      : prisma.restaurant;
    const item = await (model as typeof prisma.hotel).findUnique({
      where: { id: data.itemId },
      select: { id: true },
    });
    if (!item) {
      return NextResponse.json({ error: 'Item not found' }, { status: 404 });
    }

    // Check if user already reviewed this item
    const existing = await prisma.review.findFirst({
      where: { userId, itemId: data.itemId, itemType: data.itemType },
    });
    if (existing) {
      return NextResponse.json(
        { error: 'You have already reviewed this item' },
        { status: 409 }
      );
    }

    // "Verified" = the reviewer has a paid booking for this exact item.
    // Reviews are still allowed without one; the flag lets the UI tell them
    // apart (it used to exist in the schema but was never set).
    const paidBooking = await prisma.booking.findFirst({
      where: {
        userId,
        itemId: data.itemId,
        itemType: data.itemType,
        paymentStatus: 'paid',
        status: { in: ['confirmed', 'refund_requested'] },
      },
      select: { id: true },
    });

    // Review + recomputed rating in ONE transaction, using a DB aggregate
    // instead of loading every review into memory.
    const review = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      const created = await tx.review.create({
        data: {
          userId,
          itemId: data.itemId,
          itemType: data.itemType,
          rating: data.rating,
          title: data.title,
          comment: data.comment,
          verified: Boolean(paidBooking),
        },
      });

      // One statement computes and stores the rating. Reading the average and
      // then writing it loses a concurrent review: both transactions read the
      // same rows and the second write overwrites the first, so the stored
      // rating stops matching the reviews (DATA-12). The table name comes from
      // this literal map, never from the request: itemType is a zod enum, and
      // that is what keeps the interpolation safe.
      const ratingTable = RATING_TABLE[data.itemType];
      await tx.$executeRawUnsafe(
        `UPDATE "${ratingTable}"
            SET rating = COALESCE((SELECT ROUND(AVG(rating)::numeric, 1) FROM "Review"
                                    WHERE "itemId" = $1 AND "itemType" = $2), 0),
                "reviewCount" = (SELECT COUNT(*) FROM "Review"
                                  WHERE "itemId" = $1 AND "itemType" = $2)
          WHERE id = $1`,
        data.itemId,
        data.itemType
      );

      return created;
    }, { maxWait: TX_MAX_WAIT_MS, timeout: TX_TIMEOUT_MS });

    return NextResponse.json(review, { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.errors[0].message }, { status: 400 });
    }
    // Concurrent double-submit hitting the (userId, itemId, itemType) unique
    // constraint (see prisma/manual-migrations/001_security_constraints.sql).
    if (isUniqueViolation(error)) {
      return NextResponse.json({ error: 'You have already reviewed this item' }, { status: 409 });
    }
    console.error('Review creation error:', safeError(error));
    return NextResponse.json({ error: 'Failed to create review' }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  try {
    const limited = await checkRateLimit(request, 'publicRead');
    if (limited) {return limited;}
    const { searchParams } = new URL(request.url);
    const itemId   = searchParams.get('itemId');
    const itemType = searchParams.get('itemType');
    const { page, limit, skip } = parsePagination(searchParams, 10, 50);

    if (!itemId || !itemType || !['hotel', 'attraction', 'restaurant'].includes(itemType)) {
      return NextResponse.json({ error: 'itemId and a valid itemType are required' }, { status: 400 });
    }

    const [reviews, total] = await Promise.all([
      prisma.review.findMany({
        where: { itemId, itemType },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        // The public list shows who wrote a review, not which account wrote it:
        // a user id is an identifier an attacker can carry to other endpoints
        // (SEC-L4).
        include: {
          user: { select: { name: true, image: true } },
        },
      }),
      prisma.review.count({ where: { itemId, itemType } }),
    ]);

    return NextResponse.json({
      reviews,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (error) {
    console.error('Get reviews error:', safeError(error));
    return NextResponse.json({ error: 'Failed to fetch reviews' }, { status: 500 });
  }
}
