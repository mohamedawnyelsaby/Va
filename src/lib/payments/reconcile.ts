// src/lib/payments/reconcile.ts
//
// Drives ONE of our payments to a consistent end state using Pi's own record
// as the source of truth. Shared by:
//   - POST /api/payments/pi/recover   (the SDK reported an incomplete payment)
//   - GET  /api/cron/reconcile-payments (safety net for users who never come back)
//
// It makes the SAME checks /approve and /complete make (amount, reference,
// linkage, direction) and, like /complete, closes the payment on Pi
// (`developer_completed`) BEFORE persisting. Without that last step a payment
// could be 'completed' here yet stay "incomplete" on Pi, and Pi allows only one
// open payment per user, so they would be unable to pay again.
//
// Two states are never left behind: a payment that is terminal here but still
// open on Pi is closed there, and a payment that Pi approved with no transaction
// at all is closed out after an hour (see STUCK_AFTER_MS). Anything that might
// be money that moved is left untouched and flagged for a human instead.

import type { Prisma } from '@prisma/client';
import { prisma, TX_MAX_WAIT_MS, TX_TIMEOUT_MS } from '@/lib/db';
import { logger } from '@/lib/logger';
import { captureException } from '@/lib/monitoring/sentry';
import { cancelPayment, completePayment, getPayment } from '@/lib/pi-network/platform-api';
import type { PiPayment } from '@/lib/pi-network/platform-api';
import { finalizePayment } from '@/lib/payments/finalize';
import { transitionPayment } from '@/lib/payments/state-machine';
import { paymentStuckSince } from '@/lib/payments/stuck-clock';
import { runAfterResponse } from '@/lib/after-response';
import { sendBookingCancellation } from '@/lib/email/notifications';

const AMOUNT_TOLERANCE = 1e-6;

/**
 * How long an approved payment may sit without a transaction before it is
 * closed out. An approved payment with no transaction holds its booking at
 * 'processing' (unpayable, uncancellable, holding inventory) and holds one of
 * the user's Pi payments open, and nothing else ever releases either.
 */
export const STUCK_AFTER_MS = 60 * 60 * 1000;

/** Reasons recorded on a payment that a human has to look at. */
export const REVIEW_REASON = {
  transactionUnverified: 'Pi reports a transaction that is not verified',
  stillPending: 'Pi approved the payment but our record is still pending',
  cancelRefused: 'A stale approved payment could not be cancelled on Pi',
  piUnreachable: 'Pi could not be asked about this payment',
  reconcileFailed: 'Driving this payment failed (database or finalize error), not Pi',
} as const;

export interface ReconcilablePayment {
  id: string;
  bookingId: string | null;
  status: string;
  amount: number;
  piPaymentId: string | null;
  /**
   * Last write to the row. NOT the stuck clock: the cron's claim rewrites
   * it on every pass (see stuck-clock.ts). Only a fallback.
   */
  updatedAt: Date;
}

/**
 * Durable marker that a payment needs a human. It lives on the payment's own
 * metadata (not only in Sentry) so it survives and can be found later, and it
 * moves the row's updatedAt, which is the cron's rotation key: that is what
 * stops one stuck payment from occupying the batch run after run.
 */
export async function flagPaymentForReview(paymentId: string, reason: string): Promise<void> {
  try {
    const row = await prisma.payment.findUnique({
      where: { id: paymentId },
      select: { metadata: true },
    });
    if (!row) {return;}
    const meta = (row.metadata ?? {}) as Record<string, unknown>;
    const previous = meta.needsReview as { since?: string } | undefined;
    const now = new Date().toISOString();
    // Atomic merge: the marker must survive a finalize that writes the same
    // column at the same moment (PAY-14).
    await prisma.$executeRaw`UPDATE "Payment" SET metadata = COALESCE(metadata, '{}'::jsonb) || ${JSON.stringify({
      needsReview: { reason, since: previous?.since ?? now, lastCheckedAt: now },
    })}::jsonb WHERE id = ${paymentId}`;
  } catch (err) {
    // The marker is a safety net, never a reason to fail a reconcile pass.
    logger.warn('[reconcile] could not record the review marker:', err instanceof Error ? err.message : err);
  }
}

export type ReconcileResult =
  | { resolved: 'already_completed' | 'cancelled' | 'failed' | 'cancelled_unapproved' | 'cancelled_stale' | 'pending_transaction'; paymentId: string }
  | { resolved: 'finalized'; paymentId: string; finalized: boolean; cashback: number }
  /** Pi's record does not match ours; nothing was changed. */
  | { resolved: 'refused'; paymentId: string; problems: string[] }
  /** Pi did not accept our "complete" call; nothing was persisted. Retry later. */
  | { resolved: 'pi_completion_failed'; paymentId: string };

async function closeOnPi(
  piPaymentId: string,
  txid: string,
  context: Record<string, unknown>
): Promise<boolean> {
  try {
    await completePayment(piPaymentId, txid);
    return true;
  } catch (err) {
    // The call can fail even though Pi did record the completion; re-check.
    try {
      if ((await getPayment(piPaymentId)).status?.developer_completed) {return true;}
    } catch {
      /* fall through */
    }
    captureException(err instanceof Error ? err : new Error(String(err)), {
      context: 'payments/reconcile',
      ...context,
    });
    return false;
  }
}

export async function reconcilePiPayment(params: {
  payment: ReconcilablePayment;
  piPayment: PiPayment;
  piPaymentId: string;
  requestId: string;
  source: 'recover' | 'reconcile';
}): Promise<ReconcileResult> {
  const { payment, piPayment, piPaymentId, requestId, source } = params;

  const referencedPaymentId = (piPayment.metadata as { paymentId?: string } | undefined)?.paymentId;
  const txid = piPayment.transaction?.txid;
  const hasVerifiedTx = Boolean(txid && piPayment.transaction?.verified);
  // "Any transaction" is deliberately wider than "a verified one": an
  // unverified transaction may be money that moved, and nothing here may ever
  // cancel or discard a payment in that state.
  const hasAnyTransaction = Boolean(txid) || Boolean(piPayment.status?.transaction_verified);
  const ctx = { paymentId: payment.id, piPaymentId, requestId };

  // Already settled on our side. If Pi still shows it open (an earlier
  // recover finalized without closing it), close it now so the user is not
  // blocked from creating a new payment.
  if (payment.status === 'completed') {
    if (
      hasVerifiedTx &&
      txid &&
      payment.piPaymentId === piPaymentId &&
      !piPayment.status?.developer_completed
    ) {
      await closeOnPi(piPaymentId, txid, ctx);
    }
    return { resolved: 'already_completed', paymentId: payment.id };
  }
  if (payment.status === 'cancelled' || payment.status === 'failed') {
    // Our row is terminal, so this payment can never be completed here. If Pi
    // still holds it open, close it there too: Pi allows one open payment per
    // user, so an open one left behind blocks the user's next payment (this is
    // the shape /approve leaves when its own write lost the race). A payment
    // carrying a transaction is never touched: that may be money that moved.
    // A transaction on a payment we already cancelled is money that moved
    // against a released booking. Nothing here may act on it, and nothing else
    // will ever see it either: the sweep returns the same answer every day. A
    // human is told, once per pass, and decides.
    if (hasAnyTransaction) {
      await flagPaymentForReview(payment.id, REVIEW_REASON.transactionUnverified);
      return { resolved: payment.status, paymentId: payment.id };
    }
    if (
      payment.piPaymentId === piPaymentId &&
      !piPayment.status?.developer_completed &&
      !piPayment.status?.cancelled &&
      !piPayment.status?.user_cancelled &&
      !hasAnyTransaction
    ) {
      try {
        await cancelPayment(piPaymentId);
      } catch (err) {
        logger.warn('[reconcile] could not close a terminal payment on Pi:', err instanceof Error ? err.message : err);
      }
    }
    return { resolved: payment.status, paymentId: payment.id };
  }

  // Pi says it was cancelled: mirror that locally and stop - unless a
  // transaction exists on the payment. A cancelled A2U send that went through
  // anyway is reported cancelled by Pi and still carries a txid, and mirroring
  // that answer releases a booking somebody paid for. An unverified transaction
  // is money that may have moved, so neither is cancelled: a human is told.
  if (piPayment.status?.cancelled || piPayment.status?.user_cancelled) {
    if (hasAnyTransaction) {
      await flagPaymentForReview(payment.id, REVIEW_REASON.transactionUnverified);
      return { resolved: 'pending_transaction', paymentId: payment.id };
    }
    const cancelled = await prisma.$transaction((tx: Prisma.TransactionClient) =>
      transitionPayment(tx, {
        paymentId: payment.id,
        from: ['pending', 'created', 'approved'],
        to: 'cancelled',
        actor: 'reconcile',
        reason: 'Pi reports the payment was cancelled',
      })
    , { maxWait: TX_MAX_WAIT_MS, timeout: TX_TIMEOUT_MS });
    // Only release the room when the row actually moved. A transition that
    // returned false means it was already in another state, and cancelling the
    // booking on top of that would release a room for a payment still in flight.
    if (cancelled && payment.bookingId) {
      await prisma.booking.updateMany({
        where: { id: payment.bookingId, paymentStatus: { not: 'paid' } },
        data: { status: 'cancelled', paymentStatus: 'failed' },
      });
    }
    return { resolved: 'cancelled', paymentId: payment.id };
  }

  // Pi has a verified transaction: verify it against OUR record, close it on
  // Pi, then persist exactly once.
  if (hasVerifiedTx && txid) {
    const problems: string[] = [];
    if (!payment.piPaymentId || payment.piPaymentId !== piPaymentId) {
      problems.push('payment not linked to this Pi payment');
    }
    if (referencedPaymentId !== payment.id) {problems.push('payment reference mismatch');}
    if (Math.abs(piPayment.amount - payment.amount) > AMOUNT_TOLERANCE) {
      problems.push('amount mismatch');
    }
    if (piPayment.direction && piPayment.direction !== 'user_to_app') {
      problems.push('wrong direction');
    }
    if (problems.length > 0) {
      logger.warn(`[reconcile] Refusing to finalize ${payment.id}: ${problems.join(', ')}`);
      captureException(new Error('Pi payment failed verification during reconcile'), {
        context: 'payments/reconcile',
        ...ctx,
        problems,
      });
      // A refusal is not an outcome a machine can finish: money may have moved
      // and Pi's own view has to stay as it is until a human looks. Without this
      // marker the only trace was the Sentry event above, so the payment looked
      // untouched in the database and the same pass refused it again every day.
      // Nothing is cancelled here, deliberately (PAY-1).
      await flagPaymentForReview(payment.id, problems.join('; '));
      return { resolved: 'refused', paymentId: payment.id, problems };
    }

    if (!piPayment.status?.developer_completed) {
      const closed = await closeOnPi(piPaymentId, txid, ctx);
      if (!closed) {return { resolved: 'pi_completion_failed', paymentId: payment.id };}
    }

    try {
      const result = await finalizePayment({
        paymentId: payment.id,
        txid,
        requestId: `${source}-${piPaymentId}`,
        allowedFrom: ['pending', 'created', 'approved'],
        source,
      });
      return {
        resolved: 'finalized',
        paymentId: payment.id,
        finalized: result.finalized,
        cashback: result.cashback,
      };
    } catch (err) {
      if (err instanceof Error && err.message === 'TXID_ALREADY_USED') {
        captureException(err, { context: 'payments/reconcile', ...ctx });
        return { resolved: 'refused', paymentId: payment.id, problems: ['transaction already used'] };
      }
      throw err;
    }
  }

  // Not yet approved on Pi and no transaction: Pi never saw money move, so
  // it is safe to cancel and let the user try again cleanly.
  if (!piPayment.status?.developer_approved) {
    // A transaction on a payment Pi never approved is still money that may have
    // moved: an A2U send can land before the approval flag is read. Nothing is
    // cancelled on either side when one exists.
    if (hasAnyTransaction) {
      await flagPaymentForReview(payment.id, REVIEW_REASON.transactionUnverified);
      return { resolved: 'pending_transaction', paymentId: payment.id };
    }
    try {
      await cancelPayment(piPaymentId);
    } catch (err) {
      logger.warn('[reconcile] cancelPayment failed:', err instanceof Error ? err.message : err);
    }
    await prisma.$transaction((tx: Prisma.TransactionClient) =>
      transitionPayment(tx, {
        paymentId: payment.id,
        from: ['pending'],
        to: 'cancelled',
        actor: 'reconcile',
        reason: 'Never approved on Pi and no transaction: cancelled so the user can retry',
      })
    , { maxWait: TX_MAX_WAIT_MS, timeout: TX_TIMEOUT_MS });
    return { resolved: 'cancelled_unapproved', paymentId: payment.id };
  }

  // Approved on Pi, no verified transaction yet. The clock is the newest
  // status-change event, never updatedAt: the cron's claim rewrites updatedAt
  // on every pass, so at any cadence faster than this threshold it would reset
  // the clock the threshold is measured against and the rule would never fire.
  const blockedMs = Date.now() - (await paymentStuckSince(payment)).getTime();
  if (blockedMs < STUCK_AFTER_MS) {
    // Normal in-flight payment: give it the hour.
    return { resolved: 'pending_transaction', paymentId: payment.id };
  }

  // Our own row may still say pending or created: the write that records Pi's
  // approval can lose a race, and the payment is approved on Pi either way. With
  // no transaction at all, all three are the same situation (D3).
  const closableStale = ['approved', 'pending', 'created'].includes(payment.status);
  if (hasAnyTransaction || !closableStale) {
    // Money may have moved (an unverified transaction), or Pi approved a
    // payment our record never moved: nothing destructive, and a human has to
    // look. The cron keeps selecting it, and the marker moves updatedAt, which
    // is the cron's rotation key.
    await flagPaymentForReview(
      payment.id,
      hasAnyTransaction ? REVIEW_REASON.transactionUnverified : REVIEW_REASON.stillPending
    );
    return { resolved: 'pending_transaction', paymentId: payment.id };
  }

  // Approved on Pi with no transaction at all for an hour: Pi never saw money
  // move, so this is the same situation as a never-approved payment and can be
  // closed the same way. Without it the booking stays at 'processing' (it can
  // be neither paid nor cancelled and keeps holding a room) and the payment
  // keeps one of the user's Pi payments open, both forever.
  try {
    await cancelPayment(piPaymentId);
  } catch (err) {
    logger.warn('[reconcile] cancelPayment failed for a stale approved payment:', err instanceof Error ? err.message : err);
    await flagPaymentForReview(payment.id, REVIEW_REASON.cancelRefused);
    return { resolved: 'pending_transaction', paymentId: payment.id };
  }

  const cancelled = await prisma.$transaction((tx: Prisma.TransactionClient) =>
    transitionPayment(tx, {
      paymentId: payment.id,
      from: ['approved', 'pending', 'created'],
      to: 'cancelled',
      actor: 'reconcile',
      reason: 'Approved on Pi with no transaction for an hour: closed so the booking and the Pi account are freed',
    })
  , { maxWait: TX_MAX_WAIT_MS, timeout: TX_TIMEOUT_MS });
  if (!cancelled) {
    // Something else moved the row between the read and the cancel; the next
    // pass sees the real state.
    return { resolved: 'pending_transaction', paymentId: payment.id };
  }
  if (payment.bookingId) {
    await prisma.booking.updateMany({
      where: { id: payment.bookingId, paymentStatus: { not: 'paid' } },
      data: { status: 'cancelled', paymentStatus: 'failed' },
    });

    // The sweep has just released a booking nobody paid for. Until now it did
    // that silently and the person found it gone; tell them why (PAY-5).
    const released = await prisma.booking.findUnique({
      where: { id: payment.bookingId },
      select: { bookingCode: true, user: { select: { email: true, name: true } } },
    });
    if (released?.user?.email) {
      const { bookingCode, user } = released;
      runAfterResponse('reconcile stale booking notice', () =>
        sendBookingCancellation(
          user.email,
          bookingCode,
          user.name ?? 'Traveller',
          'Your payment was never completed, so the booking was released.'
        )
      );
    }
  }
  return { resolved: 'cancelled_stale', paymentId: payment.id };
}
