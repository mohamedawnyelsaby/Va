// src/app/api/admin/refunds/route.ts
//
// Support / admin visibility and actions for refunds. Admin only (role is
// re-read from the database by requireAdmin).
//
//   GET  /api/admin/refunds?state=requested|processing|refunded|review|all
//
// 'review' is the queue of payments a human has to look at: everything
// flagPaymentForReview marked because the app could not settle it on its own
// (a transaction that does not verify, a cancel Pi refused, Pi unreachable, a
// reconcile pass that threw). Before it, those rows were only findable by hand.
//   POST /api/admin/refunds  { paymentId, action: 'send' | 'mark_manual', txid?, note? }
//   POST /api/admin/refunds  { bookingId, action: 'request', reason }
//   POST /api/admin/refunds  { bookingId, action: 'refund_manual', txid, reason }
//
// The booking forms exist because the user-facing cancel path only accepts a
// refund request while the stay is still in the future, so a booking that has
// already started had no way to be refunded by anyone. 'request' records the
// request for a booking in any state; 'refund_manual' records it and then hands
// the txid of a refund sent from the Pi Wallet to the same manual refund path
// the paymentId form uses.

import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { requireAdmin } from '@/lib/auth/guards';
import { prisma } from '@/lib/db';
import { logger } from '@/lib/logger';
import { safeError } from '@/lib/log-redact';
import { checkRateLimit } from '@/lib/rate-limit';
import {
  RefundError,
  markRefundedManually,
  processRefund,
  refundBookingManually,
  requestRefundForBooking,
} from '@/lib/payments/refund';

export const dynamic = 'force-dynamic';
// A refund sends Pi on-chain (create payment + submit + complete), which can
// take well over Vercel's short default limit.
export const maxDuration = 60;

const querySchema = z.object({
  state: z.enum(['requested', 'processing', 'refunded', 'review', 'all']).default('requested'),
});

const bodySchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('send'), paymentId: z.string().min(1).max(64) }),
  z.object({
    action: z.literal('mark_manual'),
    paymentId: z.string().min(1).max(64),
    txid: z.string().min(8).max(200),
    // PAY-3: the amount is not optional. A human who says "this refund went out"
    // has to say how much went out, and it has to match the payment.
    amount: z.number().positive(),
    note: z.string().trim().max(500).optional(),
  }),
  z.object({
    action: z.literal('request'),
    bookingId: z.string().min(1).max(64),
    reason: z.string().trim().min(3).max(500),
  }),
  z.object({
    action: z.literal('refund_manual'),
    bookingId: z.string().min(1).max(64),
    txid: z.string().min(8).max(200),
    amount: z.number().positive(),
    reason: z.string().trim().min(3).max(500),
  }),
]);

export async function GET(request: NextRequest) {
  try {
    // requireAdmin reads the role from the database, so it lives inside the
    // try: a database outage answers JSON 500 instead of a non-JSON crash.
    const guard = await requireAdmin();
    if ('response' in guard) {return guard.response;}

    const parsed = querySchema.safeParse({ state: request.nextUrl.searchParams.get('state') ?? undefined });
    if (!parsed.success) {return NextResponse.json({ error: 'Invalid state' }, { status: 400 });}

    const where =
      parsed.data.state === 'review'
        ? { metadata: { path: ['needsReview'], not: Prisma.DbNull } }
        : parsed.data.state === 'requested'
          ? { refundRequestedAt: { not: null }, refundedAt: null, refundProcessingAt: null }
          : parsed.data.state === 'processing'
            ? { refundProcessingAt: { not: null }, refundedAt: null }
            : parsed.data.state === 'refunded'
              ? { refundedAt: { not: null } }
              : { refundRequestedAt: { not: null } };

    const payments = await prisma.payment.findMany({
      where,
      orderBy: { refundRequestedAt: 'asc' },
      take: 100,
      select: {
        id: true, status: true, amount: true, piTxid: true, bookingId: true,
        refundRequestedAt: true, refundProcessingAt: true, refundedAt: true,
        refundReason: true, refundTxid: true, refundedBy: true,
        user: { select: { id: true, email: true, piUsername: true } },
        booking: { select: { bookingCode: true, itemName: true } },
        events: { orderBy: { createdAt: 'asc' }, select: { fromStatus: true, toStatus: true, actor: true, reason: true, createdAt: true } },
      },
    });

    return NextResponse.json({ count: payments.length, payments });
  } catch (error) {
    logger.error('[admin/refunds] could not list refunds:', safeError(error));
    return NextResponse.json({ error: 'Failed to load refunds' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const limited = await checkRateLimit(request, 'payment');
  if (limited) {return limited;}

  const guard = await requireAdmin();
  if ('response' in guard) {return guard.response;}

  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await request.json());
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }

  try {
    const result =
      body.action === 'send'
        ? await processRefund({ paymentId: body.paymentId, adminId: guard.userId })
        : body.action === 'mark_manual'
          ? await markRefundedManually({
              paymentId: body.paymentId,
              adminId: guard.userId,
              txid: body.txid,
              amount: body.amount,
              note: body.note,
            })
          : body.action === 'request'
            ? await requestRefundForBooking({
                bookingId: body.bookingId,
                adminId: guard.userId,
                reason: body.reason,
              })
            : await refundBookingManually({
                bookingId: body.bookingId,
                adminId: guard.userId,
                txid: body.txid,
                amount: body.amount,
                reason: body.reason,
              });
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    if (error instanceof RefundError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    logger.error('[admin/refunds] unexpected error:', safeError(error));
    return NextResponse.json({ error: 'Refund failed' }, { status: 500 });
  }
}
