// src/app/api/webhooks/pi/route.ts
//
// FIXES
// - payment_completed now goes through finalizePayment(): the payment is
//   finished ONCE. Before, this handler credited cashback again even when
//   /api/payments/pi/complete had already done it (double cashback), computed
//   it from the webhook payload instead of our own record, and could be
//   replayed.
// - The payload amount must match our stored amount.
// - cancelled / failed events can no longer overwrite a payment that is
//   already completed (or a booking that is already paid).
// - A non-numeric timestamp no longer bypasses the replay window.
// - Uses the shared verifyPiSignature (was duplicated).
// NOTE: public/pi-app.json was deleted (PI-4): it was not a Pi artifact, it was
// served identically from both networks, and it carried the developer wallet
// address in a public repository. The Pi portal is the listing source. Nothing
// points Pi at this URL today, so this handler
// only runs if you configure the webhook in the Pi Developer Portal.

import type { Prisma } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { prisma, TX_MAX_WAIT_MS, TX_TIMEOUT_MS } from '@/lib/db';
import { logger } from '@/lib/logger';
import { safeError } from '@/lib/log-redact';
import { verifyPiSignature } from '@/lib/pi-network/platform-api';
import { finalizePayment } from '@/lib/payments/finalize';
import { flagPaymentForReview } from '@/lib/payments/reconcile';
import { transitionPayment } from '@/lib/payments/state-machine';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const WEBHOOK_TIMEOUT = 5 * 60 * 1000; // 5 minutes
const AMOUNT_TOLERANCE = 1e-6;
// A claim older than this is treated as abandoned: the delivery that wrote it
// died before it could record the outcome, so the next delivery takes it over
// instead of dropping the event. Same length as the replay window, after which
// Pi's own delivery of this event is expired anyway.
const CLAIM_STALE_MS = WEBHOOK_TIMEOUT;

interface PiWebhookPayment {
  identifier: string;
  amount: number;
  direction?: string;
  transaction?: {
    txid: string;
    verified: boolean;
  };
}

interface PiWebhookPayload {
  event: string;
  payment: PiWebhookPayment;
}

export async function POST(request: NextRequest) {
  const requestId = crypto.randomUUID();
  const startTime = Date.now();
  let claimKey: string | null = null;

  try {
    const signature = request.headers.get('x-pi-signature');
    const timestamp = request.headers.get('x-pi-timestamp');

    if (!signature || !timestamp) {
      return NextResponse.json({ error: 'Missing headers' }, { status: 400 });
    }

    const body = await request.text();
    if (!body) {
      return NextResponse.json({ error: 'Empty body' }, { status: 400 });
    }

    if (!verifyPiSignature(body, signature, timestamp)) {
      logger.error(`[${requestId}] ❌ Invalid webhook signature`);
      return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
    }

    // Replay protection: the timestamp must be numeric and recent.
    const timestampMs = Number.parseInt(timestamp, 10);
    if (!Number.isFinite(timestampMs) || Math.abs(Date.now() - timestampMs) > WEBHOOK_TIMEOUT) {
      return NextResponse.json({ error: 'Webhook expired or invalid timestamp' }, { status: 400 });
    }

    const payload = JSON.parse(body) as PiWebhookPayload;
    const { event, payment } = payload;

    if (!payment?.identifier || typeof payment.identifier !== 'string') {
      return NextResponse.json({ error: 'Invalid payload' }, { status: 400 });
    }

    logger.log(`[${requestId}] 📦 Event: ${event} payment=${payment.identifier}`);

    // Duplicate delivery guard. Pi can deliver the same event twice, and two
    // instances can receive both deliveries at the same moment: a read-then-write
    // lets both see nothing and both process, and a payment is credited twice.
    // The check runs inside a transaction that first takes an advisory lock keyed
    // on this payment and this event, so a second delivery of the same event waits
    // for the first to finish. A delivery for a different payment uses a different
    // key and is not blocked (DATA-16).
    //
    // The claim row is the duplicate marker, not a note beside it. Deduping on the
    // *processed* row alone left the whole of the processing as an open window:
    // that row is written after the work, outside the lock, so two deliveries that
    // arrived together both found nothing and both processed. Run 52852569610 is
    // that window: 0 of 2 deliveries answered "Already processed", and the same
    // head passed on the run before it. The claim is written inside the lock, so
    // the second delivery sees it whether or not the first has finished.
    claimKey = `${payment.identifier}:${event}`;
    const key = claimKey;
    const claim = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${key}))`;

      const existingLog = await tx.auditLog.findFirst({
        where: {
          action: 'pi_webhook_processed',
          entityType: 'payment',
          entityId: payment.identifier,
          changes: { contains: `"event":"${event}"` },
        },
      });
      if (existingLog) {return 'duplicate' as const;}

      const heldClaim = await tx.auditLog.findFirst({
        where: { action: 'pi_webhook_claimed', entityType: 'payment', entityId: key },
        select: { id: true, createdAt: true },
      });
      if (heldClaim) {
        const ageMs = Date.now() - heldClaim.createdAt.getTime();
        if (ageMs < CLAIM_STALE_MS) {return 'duplicate' as const;}
        // Abandoned by a delivery that died mid-processing. Take it over rather
        // than drop the event.
        await tx.auditLog.delete({ where: { id: heldClaim.id } });
      }

      // The claim is an insert, so the unique index proposed in
      // docs/schema-proposal.md makes it atomic on its own once it exists. Until
      // then the lock above is what serialises, and the claim itself is what the
      // next delivery sees.
      try {
        await tx.auditLog.create({
          data: {
            action: 'pi_webhook_claimed',
            entityType: 'payment',
            entityId: key,
            changes: JSON.stringify({ event }),
          },
        });
      } catch (err) {
        if ((err as { code?: unknown }).code === 'P2002') {return 'duplicate' as const;}
        throw err;
      }
      return 'proceed' as const;
    }, { maxWait: TX_MAX_WAIT_MS, timeout: TX_TIMEOUT_MS });

    if (claim === 'duplicate') {
      return NextResponse.json({ success: true, message: 'Already processed', requestId });
    }

    let result;
    switch (event) {
      case 'payment_completed':
        result = await handlePaymentCompleted(payment, requestId);
        break;
      case 'payment_cancelled':
        result = await handlePaymentClosed(payment, 'cancelled');
        break;
      case 'payment_failed':
        result = await handlePaymentClosed(payment, 'failed');
        break;
      default:
        return NextResponse.json({ error: 'Unknown event' }, { status: 400 });
    }

    const duration = Date.now() - startTime;
    await prisma.auditLog.create({
      data: {
        action: 'pi_webhook_processed',
        entityType: 'payment',
        entityId: payment.identifier,
        changes: JSON.stringify({ event, result, processingTime: duration, requestId }),
      },
    });

    return NextResponse.json({ success: true, requestId, processingTime: duration, result });
  } catch (error) {
    logger.error(`[${requestId}] ❌ Webhook error:`, safeError(error));
    // We did not process the event, so we must not keep the claim: a retry inside
    // the stale window would otherwise be answered "Already processed" for work
    // that never happened.
    if (claimKey) {
      await prisma.auditLog
        .deleteMany({ where: { action: 'pi_webhook_claimed', entityType: 'payment', entityId: claimKey } })
        .catch((releaseError: unknown) => {
          logger.error(`[${requestId}] ❌ Could not release webhook claim`, safeError(releaseError));
        });
    }
    return NextResponse.json({ error: 'Internal error', requestId }, { status: 500 });
  }
}

async function handlePaymentCompleted(payment: PiWebhookPayment, requestId: string) {
  const dbPayment = await prisma.payment.findFirst({
    where: { piPaymentId: payment.identifier },
    select: { id: true, amount: true, bookingId: true },
  });
  if (!dbPayment) {
    throw new Error('Payment not found');
  }

  if (!payment.transaction?.txid || !payment.transaction?.verified) {
    throw new Error('Transaction not verified');
  }
  if (Math.abs(payment.amount - dbPayment.amount) > AMOUNT_TOLERANCE) {
    throw new Error('Amount mismatch');
  }

  const result = await finalizePayment({
    paymentId: dbPayment.id,
    txid: payment.transaction.txid,
    requestId,
    allowedFrom: ['pending', 'approved'],
    source: 'webhook',
  });

  return {
    paymentId: dbPayment.id,
    bookingId: dbPayment.bookingId,
    finalized: result.finalized,
    cashback: result.cashback,
  };
}

/** payment_cancelled / payment_failed: never touches a completed payment. */
async function handlePaymentClosed(payment: PiWebhookPayment, status: 'cancelled' | 'failed') {
  const dbPayment = await prisma.payment.findFirst({
    where: { piPaymentId: payment.identifier },
    select: { id: true, bookingId: true },
  });
  if (!dbPayment) {
    return { status: 'not_found' };
  }

  // A payment that carries a transaction may be money that moved, and a payment
  // in the wrong direction is not ours to close. Either way the booking is left
  // alone: a payment event never unmakes a booking a person may have paid for.
  // A human is told instead (PAY-8).
  const carriesTransaction =
    Boolean(payment.transaction?.txid) || payment.transaction?.verified === true;
  const wrongDirection = Boolean(payment.direction) && payment.direction !== 'user_to_app';
  if (carriesTransaction || wrongDirection) {
    await flagPaymentForReview(
      dbPayment.id,
      carriesTransaction
        ? 'webhook cancel ignored: a transaction is attached'
        : 'webhook cancel ignored: wrong direction'
    );
    return { paymentId: dbPayment.id, status: 'flagged' };
  }

  return prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    const moved = await transitionPayment(tx, {
      paymentId: dbPayment.id,
      from: ['pending', 'created', 'approved'],
      to: status,
      actor: 'webhook',
      reason: `Pi reported payment_${status}`,
      ...(status === 'failed' ? { data: { errorMessage: 'Payment failed' } } : {}),
    });
    const updated = { count: moved ? 1 : 0 };

    if (updated.count > 0 && dbPayment.bookingId) {
      await tx.booking.updateMany({
        where: { id: dbPayment.bookingId, paymentStatus: { not: 'paid' } },
        data: { status: 'cancelled', paymentStatus: 'failed' },
      });
    }

    return { paymentId: dbPayment.id, status: updated.count > 0 ? status : 'unchanged' };
  }, { maxWait: TX_MAX_WAIT_MS, timeout: TX_TIMEOUT_MS });
}

// Block other HTTP methods
export async function GET() {
  return NextResponse.json({ error: 'Method not allowed' }, { status: 405, headers: { Allow: 'POST' } });
}
