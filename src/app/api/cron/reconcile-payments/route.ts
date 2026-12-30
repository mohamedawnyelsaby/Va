// src/app/api/cron/reconcile-payments/route.ts
//
// Safety net for Pi payments. Pi does not push signed webhooks we can rely on,
// so if a user pays and then closes the app, nothing on the server ever learns
// the payment finished: the booking stays pending and the Pi payment stays
// open (blocking the user's next payment). The /recover endpoint only runs
// when that user comes back. This job sweeps stale 'pending'/'approved'
// payments and drives each through the SAME verification + finalize logic.
//
// Auth: Vercel Cron sends `Authorization: Bearer $CRON_SECRET`. The route is
// closed (503) when CRON_SECRET is not set, so it can never be triggered
// anonymously.

import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { logger } from '@/lib/logger';
import { safeError } from '@/lib/log-redact';
import { retryFailedEmails } from '@/lib/email/retry';
import { captureException } from '@/lib/monitoring/sentry';
import { getPayment } from '@/lib/pi-network/platform-api';
import { reconcilePiPayment, flagPaymentForReview, REVIEW_REASON, STUCK_AFTER_MS } from '@/lib/payments/reconcile';
import { paymentStuckSince } from '@/lib/payments/stuck-clock';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Give the normal flow time to finish before we step in.
const MIN_AGE_MS = 10 * 60 * 1000;
// A claimed payment is invisible to other runs for this long: the claim moves
// updatedAt forward, so a run that dies mid-payment costs one lease, not the
// next day's sweep.
const CLAIM_LEASE_MS = 5 * 60 * 1000;
const BATCH_SIZE = 25;
// Drain the backlog instead of taking one fixed bite a day. There is no upper
// age bound any more: a payment older than a week used to be dropped silently,
// and Pi allows one open payment per user, so that user could not pay for
// anything until someone noticed. Both limits stay inside the 60 s budget.
const MAX_BATCHES = 10;
const RUN_BUDGET_MS = 45_000;

function isAuthorized(request: NextRequest, secret: string): boolean {
  const provided = Buffer.from(request.headers.get('authorization') ?? '');
  const expected = Buffer.from(`Bearer ${secret}`);
  return provided.length === expected.length && crypto.timingSafeEqual(provided, expected);
}

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json({ error: 'Not configured' }, { status: 503 });
  }
  if (!isAuthorized(request, secret)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const startedAt = Date.now();
  const summary: Record<string, number> = {};
  const bump = (key: string) => {
    summary[key] = (summary[key] ?? 0) + 1;
  };

  // Failed emails are retried here too: the refund request is the admin's only
  // signal that money was asked back, and a send that timed out is invisible
  // without this (DATA-9). Bounded, one attempt per email, marker written first.
  try {
    const retriedEmails = await retryFailedEmails();
    if (retriedEmails > 0) {logger.log(`[cron] retried ${retriedEmails} failed email(s)`);}
  } catch (error) {
    logger.warn('[cron] email retry sweep failed:', safeError(error));
  }

  let checked = 0;

  for (let batch = 0; batch < MAX_BATCHES; batch++) {
    if (Date.now() - startedAt > RUN_BUDGET_MS) {break;}

    const now = new Date();
    // Claimed rows carry a fresh updatedAt, so they are not selected here: two
    // runs (or two batches) never work on the same payment, and a row that
    // keeps failing moves to the back of the queue instead of starving it.
    const claimableBefore = new Date(now.getTime() - CLAIM_LEASE_MS);

    const stale = await prisma.payment.findMany({
      where: {
        status: { in: ['pending', 'created', 'approved'] },
        piPaymentId: { not: null },
        createdAt: { lt: new Date(now.getTime() - MIN_AGE_MS) },
        updatedAt: { lt: claimableBefore },
      },
      orderBy: { updatedAt: 'asc' },
      take: BATCH_SIZE,
      select: { id: true, bookingId: true, status: true, amount: true, piPaymentId: true, updatedAt: true },
    });
    if (stale.length === 0) {break;}

    // Sequential on purpose: gentle on Pi's API and on our DB.
    for (const payment of stale) {
      if (Date.now() - startedAt > RUN_BUDGET_MS) {break;}
      const piPaymentId = payment.piPaymentId;
      if (!piPaymentId) {continue;}

      // Atomic claim: only the caller that moves updatedAt forward gets the
      // row, so a concurrent run cannot process the same payment twice.
      const claim = await prisma.payment.updateMany({
        where: { id: payment.id, status: { in: ['pending', 'created', 'approved'] }, updatedAt: { lt: claimableBefore } },
        data: { updatedAt: now },
      });
      if (claim.count === 0) {continue;}

      checked++;
      // Which call failed decides what the review marker says: "Pi could not be
      // asked" and "the reconcile itself threw" are different problems for
      // whoever reads the marker, and only the first one is about Pi.
      let stage: 'pi' | 'reconcile' = 'pi';
      try {
        const piPayment = await getPayment(piPaymentId);
        stage = 'reconcile';
        const result = await reconcilePiPayment({
          payment,
          piPayment,
          piPaymentId,
          requestId: `cron-${piPaymentId}`,
          source: 'reconcile',
        });
        bump(result.resolved);
      } catch (err) {
        bump('error');
        logger.error('[cron/reconcile] failed for payment', payment.id, err instanceof Error ? err.message : err);
        captureException(err instanceof Error ? err : new Error(String(err)), {
          context: 'cron/reconcile-payments',
          paymentId: payment.id,
        });
        // Same clock as reconcile.ts: the claim above already moved updatedAt
        // forward, so the grace period is measured from the payment's last
        // status change instead. The reason names what actually failed.
        const stuckSince = await paymentStuckSince(payment);
        if (now.getTime() - stuckSince.getTime() >= STUCK_AFTER_MS) {
          await flagPaymentForReview(
            payment.id,
            stage === 'pi' ? REVIEW_REASON.piUnreachable : REVIEW_REASON.reconcileFailed
          );
        }
      }
    }

    if (stale.length < BATCH_SIZE) {break;}
  }

  logger.log(`[cron/reconcile] checked ${checked} payment(s):`, JSON.stringify(summary));
  return NextResponse.json({ checked, summary });
}
