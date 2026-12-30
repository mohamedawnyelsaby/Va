// src/lib/payments/refund.ts
//
// Refund workflow for completed Pi payments.
//
//   user requests (bookings PATCH)  -> payment.refundRequestedAt / refundReason
//   support reviews (admin API)     -> processRefund() or markRefundedManually()
//   result                          -> payment 'completed' -> 'refunded',
//                                      refundedAt / refundTxid / refundedBy,
//                                      booking 'refunded', PaymentEvent + AuditLog
//
// Safety rules
// - Only a 'completed' payment with a recorded request, and not already
//   refunded or being processed, is eligible.
// - A refund can be sent ONCE: a DB claim (refundProcessingAt) is taken
//   atomically before any money moves.
// - If sending fails BEFORE anything reached the chain the claim is released.
//   If Pi were already sent (A2UPostSubmitError, or the send succeeded and the
//   local close afterwards failed) the claim is KEPT and the txid recorded, so
//   nothing is ever sent twice.

import type { Prisma } from '@prisma/client';
import { prisma, TX_MAX_WAIT_MS, TX_TIMEOUT_MS } from '@/lib/db';
import { logger } from '@/lib/logger';
import { safeError } from '@/lib/log-redact';
import { A2UPostSubmitError, sendA2UPayment, type SendA2UResult } from '@/lib/pi-network/a2u';
import { validateMemo, validatePaymentAmount } from '@/lib/pi-network/platform-api';
import { transitionPayment } from '@/lib/payments/state-machine';
import { roundPi } from '@/lib/pricing';

export interface RefundCandidate {
  status: string;
  amount: number;
  piTxid: string | null;
  refundRequestedAt: Date | null;
  refundProcessingAt: Date | null;
  refundedAt: Date | null;
}

/**
 * Returns a human-readable reason it is NOT eligible, or null when it is.
 *
 * requireRequested defaults to true: sending money needs a recorded request.
 * The admin path that RECORDS the request asks with requireRequested: false,
 * because for that caller the missing request is the thing it is about to
 * write, not a reason to refuse.
 */
export function refundIneligibleReason(
  p: RefundCandidate,
  opts: { requireRequested?: boolean } = {}
): string | null {
  if (p.status === 'refunded' || p.refundedAt) {return 'Already refunded';}
  if (p.status !== 'completed') {return `Only completed payments can be refunded (status: ${p.status})`;}
  if (!p.piTxid) {return 'Payment has no confirmed transaction';}
  if (opts.requireRequested !== false && !p.refundRequestedAt) {return 'No refund was requested for this payment';}
  if (p.refundProcessingAt) {return 'A refund is already being processed';}
  if (!validatePaymentAmount(p.amount)) {return 'Invalid payment amount';}
  return null;
}

export class RefundError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
    this.name = 'RefundError';
  }
}

const refundSelect = {
  id: true, userId: true, bookingId: true, status: true, amount: true, piTxid: true,
  refundRequestedAt: true, refundProcessingAt: true, refundedAt: true,
  user: { select: { piWalletId: true } },
  booking: { select: { bookingCode: true } },
} as const;

async function audit(adminId: string, action: string, paymentId: string, changes: object) {
  await prisma.auditLog
    .create({
      data: { userId: adminId, action, entityType: 'payment', entityId: paymentId, changes: JSON.stringify(changes) },
    })
    .catch((e: unknown) => logger.error('[refund] audit log write failed:', safeError(e)));
}

/**
 * Takes back the cashback credited when the payment completed, once, at the
 * moment the refund is recorded. Capped at the current balance, skipped when
 * there is nothing to take, and guarded by `cashbackReversed` so a second
 * recording never decrements twice. The marker is written with one atomic merge
 * so a concurrent metadata write survives (PAY-15).
 */
async function reverseCashback(tx: Prisma.TransactionClient, paymentId: string): Promise<void> {
  const row = await tx.payment.findUnique({
    where: { id: paymentId },
    select: { userId: true, metadata: true },
  });
  if (!row) {return;}
  const meta = (row.metadata ?? {}) as { cashback?: unknown; cashbackReversed?: unknown };
  if (meta.cashbackReversed !== undefined) {return;}
  const cashback = Number(meta.cashback);
  if (!Number.isFinite(cashback) || cashback <= 0) {return;}

  const owner = await tx.user.findUnique({
    where: { id: row.userId },
    select: { piBalance: true },
  });
  const reversed = roundPi(Math.min(cashback, owner?.piBalance ?? 0));
  if (reversed > 0) {
    await tx.user.update({
      where: { id: row.userId },
      data: { piBalance: { decrement: reversed } },
    });
  }

  await tx.$executeRaw`UPDATE "Payment" SET metadata = COALESCE(metadata, '{}'::jsonb) || ${JSON.stringify({
    cashbackReversed: reversed,
    cashbackReversedAt: new Date().toISOString(),
  })}::jsonb WHERE id = ${paymentId}`;
}

async function markRefunded(
  paymentId: string,
  bookingId: string | null,
  adminId: string,
  txid: string,
  amount: number,
  how: 'a2u' | 'manual',
  note?: string,
  /**
   * The claim this caller read, when the caller is marking by hand. The guard
   * below requires the row to still hold it inside the marking transaction, so a
   * send that claims the refund between the read and the write gets one of the
   * two refused instead of both closing the same refund (PAY-3).
   */
  expectedClaim?: Date | null
) {
  await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    if (expectedClaim !== undefined) {
      const held = await tx.payment.updateMany({
        where: { id: paymentId, refundProcessingAt: expectedClaim },
        data: { refundProcessingAt: expectedClaim },
      });
      if (held.count === 0) {
        throw new RefundError('The refund claim changed while this was being marked', 409);
      }
    }
    const moved = await transitionPayment(tx, {
      paymentId,
      from: ['completed'],
      to: 'refunded',
      actor: `admin:${adminId}`,
      reason: how === 'a2u' ? 'Refund sent via App-to-User payment' : `Refund sent manually${note ? `: ${note}` : ''}`,
      data: { refundedAt: new Date(), refundTxid: txid, refundAmount: amount, refundedBy: adminId },
      metadata: { txid, how },
    });
    if (!moved) {throw new RefundError('Payment is no longer refundable', 409);}
    if (bookingId) {
      await tx.booking.updateMany({
        where: { id: bookingId },
        data: { status: 'refunded', paymentStatus: 'refunded' },
      });
    }
    await reverseCashback(tx, paymentId);
  }, { maxWait: TX_MAX_WAIT_MS, timeout: TX_TIMEOUT_MS });
}

/** Support sends the refund from the Pi Wallet by hand and records the txid here. */
/** How long a claimed refund is protected from a human marking it by hand. */
export const MANUAL_MARK_CLAIM_WINDOW_MS = 15 * 60 * 1000;
const AMOUNT_TOLERANCE = 1e-6;

/**
 * A human says the money went out. PAY-3.
 *
 * The claim (refundProcessingAt) is not forced to null any more: a send that has
 * claimed the refund is in flight, and marking the same refund by hand while it
 * runs is how a refund gets closed twice. The claim is allowed through only when
 * the send itself recorded an outcome after it, or when it is old enough that the
 * send is not coming back.
 */
export async function markRefundedManually(params: {
  paymentId: string;
  adminId: string;
  txid: string;
  amount: number;
  note?: string;
}) {
  const { paymentId, adminId, txid, amount, note } = params;
  if (!txid || txid.length < 8 || txid.length > 200) {throw new RefundError('A valid txid is required', 400);}
  if (typeof amount !== 'number' || !Number.isFinite(amount)) {
    throw new RefundError('A valid amount is required', 400);
  }

  const p = await prisma.payment.findUnique({ where: { id: paymentId }, select: refundSelect });
  if (!p) {throw new RefundError('Payment not found', 404);}
  // Everything except the claim: the claim has its own rules below, and forcing
  // it to null here would be the old hole with extra steps.
  const why = refundIneligibleReason({ ...p, refundProcessingAt: null });
  if (why) {throw new RefundError(why, 409);}

  const claimAgeMs = p.refundProcessingAt ? Date.now() - p.refundProcessingAt.getTime() : null;

  if (p.refundProcessingAt) {
    const events = await prisma.paymentEvent.findMany({
      where: {
        paymentId: p.id,
        OR: [
          { reason: { startsWith: 'REFUND SEND STARTED' } },
          { reason: { startsWith: 'REFUND SENT ON-CHAIN' } },
          { reason: { startsWith: 'REFUND SEND RESULT UNKNOWN' } },
        ],
      },
      orderBy: { createdAt: 'asc' },
      select: { reason: true, createdAt: true, metadata: true },
    });
    const reasonOf = (e: { reason: string | null }) => e.reason ?? '';
    const lastStart = events
      .map((e) => reasonOf(e).startsWith('REFUND SEND STARTED'))
      .lastIndexOf(true);
    const after = events
      .slice(lastStart + 1)
      .filter(
        (e) =>
          reasonOf(e).startsWith('REFUND SENT ON-CHAIN') ||
          reasonOf(e).startsWith('REFUND SEND RESULT UNKNOWN')
      );
    const recorded = after[after.length - 1];

    if (recorded) {
      // The send said what it did. If it named a transaction, the human's txid has
      // to be that one: a different one is a different payment.
      const recordedTxid = (recorded.metadata as { txid?: string } | null)?.txid;
      if (recordedTxid && recordedTxid !== txid) {
        await audit(adminId, 'refund_manual_mismatch', p.id, {
          txid, recordedTxid, amount, claimAgeMs,
        });
        throw new RefundError(
          'The transaction recorded for this refund is a different one; check it on Pi before marking',
          409
        );
      }
    } else if (claimAgeMs !== null && claimAgeMs < MANUAL_MARK_CLAIM_WINDOW_MS) {
      throw new RefundError(
        'A refund send is still in progress for this payment; wait for it to report or for the 15-minute window',
        409
      );
    }
  }

  if (Math.abs(amount - p.amount) > AMOUNT_TOLERANCE) {
    await audit(adminId, 'refund_manual_mismatch', p.id, {
      txid, amount, paymentAmount: p.amount, claimAgeMs,
    });
    throw new RefundError(`The amount does not match the payment (${p.amount})`, 409);
  }

  const reused = await prisma.payment.findFirst({ where: { refundTxid: txid }, select: { id: true } });
  if (reused) {throw new RefundError('This txid was already used for another refund', 409);}

  await markRefunded(p.id, p.bookingId, adminId, txid, p.amount, 'manual', note, p.refundProcessingAt);
  await audit(adminId, 'refund_marked_manual', p.id, { txid, amount: p.amount, claimAgeMs, note });
  return { paymentId: p.id, status: 'refunded' as const, txid };
}

export interface AdminRefundRequest {
  paymentId: string;
  bookingId: string;
  status: string;
  refundRequestedAt: Date;
  alreadyRequested: boolean;
  cashbackReversed: number;
}

/**
 * An admin records the refund request for a booking's completed payment.
 *
 * The user-facing cancel path can only ask for a refund while the stay is still
 * in the future (bookings route requires startDate > now), so once a stay has
 * begun nobody could put the money back. This is that missing entrance, and it
 * changes no policy: the amount, the eligibility of the payment and the money
 * movement all stay where they were. It only writes the request the existing
 * refund queue reads, with the admin and the reason on it.
 *
 * The 2% cashback credited on payment is reversed here too, capped at the
 * user's current balance, exactly as the user-initiated request does, so an
 * admin refund cannot leave someone holding cashback on refunded money.
 */
export async function requestRefundForBooking(params: {
  bookingId: string;
  adminId: string;
  reason: string;
}): Promise<AdminRefundRequest> {
  const { bookingId, adminId } = params;
  const reason = params.reason.trim();
  if (reason.length < 3 || reason.length > 500) {
    throw new RefundError('A refund reason is required (3 to 500 characters)', 400);
  }

  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    select: { id: true, status: true, paymentStatus: true },
  });
  if (!booking) {throw new RefundError('Booking not found', 404);}

  const payment = await prisma.payment.findFirst({
    where: { bookingId, status: 'completed' },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true, userId: true, bookingId: true, status: true, amount: true, piTxid: true,
      metadata: true, refundRequestedAt: true, refundProcessingAt: true, refundedAt: true,
    },
  });
  if (!payment) {throw new RefundError('This booking has no completed payment to refund', 409);}

  const why = refundIneligibleReason(payment, { requireRequested: false });
  if (why) {throw new RefundError(why, 409);}

  const result = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    const now = new Date();
    // Only the first request stamps the time and the reason; a second admin
    // asking again must not overwrite who asked first or why.
    const flagged = await tx.payment.updateMany({
      where: {
        id: payment.id,
        status: 'completed',
        refundRequestedAt: null,
        refundedAt: null,
        refundProcessingAt: null,
      },
      data: { refundRequestedAt: now, refundReason: reason },
    });
    const alreadyRequested = flagged.count === 0;

    // Nothing is taken at request time any more (PAY-15); the field stays so
    // the admin response keeps its shape, and it is always 0 here.
    const cashbackReversed = 0;
    if (!alreadyRequested) {
      await tx.paymentEvent.create({
        data: {
          paymentId: payment.id,
          fromStatus: 'completed',
          toStatus: 'completed',
          actor: `admin:${adminId}`,
          reason: `Refund requested by admin: ${reason}`,
        },
      });

      // The cashback is not taken here: an admin request can be refused or never
      // processed, and the reversal happens when the refund is recorded, in
      // markRefunded, exactly as it does for the user's request (PAY-15).

      if (booking.paymentStatus !== 'refunded') {
        await tx.booking.updateMany({
          where: { id: bookingId, paymentStatus: { not: 'refunded' } },
          data: { status: 'refund_requested' },
        });
      }
    }

    const fresh = await tx.payment.findUnique({
      where: { id: payment.id },
      select: { refundRequestedAt: true },
    });

    return {
      paymentId: payment.id,
      bookingId,
      status: payment.status,
      refundRequestedAt: fresh?.refundRequestedAt ?? now,
      alreadyRequested,
      cashbackReversed,
    };
  }, { maxWait: TX_MAX_WAIT_MS, timeout: TX_TIMEOUT_MS });

  await audit(adminId, alreadyRequestedAuditAction(result.alreadyRequested), result.paymentId, {
    bookingId,
    reason,
    amount: payment.amount,
    cashbackReversed: result.cashbackReversed,
  });
  return result;
}

function alreadyRequestedAuditAction(alreadyRequested: boolean): string {
  return alreadyRequested ? 'refund_request_already_recorded' : 'refund_requested_by_admin';
}

/**
 * One admin action: record the request (if it is not recorded yet) and then
 * hand the txid of a refund sent from the Pi Wallet to the existing manual
 * refund path. No second way to move money is added here.
 */
export async function refundBookingManually(params: {
  bookingId: string;
  adminId: string;
  txid: string;
  amount: number;
  reason: string;
}) {
  const request = await requestRefundForBooking({
    bookingId: params.bookingId,
    adminId: params.adminId,
    reason: params.reason,
  });
  const marked = await markRefundedManually({
    paymentId: request.paymentId,
    adminId: params.adminId,
    txid: params.txid,
    amount: params.amount,
    note: params.reason,
  });
  return {
    ...marked,
    bookingId: request.bookingId,
    refundRequestedAt: request.refundRequestedAt,
    alreadyRequested: request.alreadyRequested,
  };
}

/** Automatic App-to-User refund. Disabled unless REFUNDS_AUTO_SEND=true. */
export async function processRefund(params: { paymentId: string; adminId: string }) {
  const { paymentId, adminId } = params;

  if (process.env.REFUNDS_AUTO_SEND !== 'true') {
    throw new RefundError('Automatic refunds are disabled. Send manually and use mark_manual.', 503);
  }

  const p = await prisma.payment.findUnique({ where: { id: paymentId }, select: refundSelect });
  if (!p) {throw new RefundError('Payment not found', 404);}
  const why = refundIneligibleReason(p);
  if (why) {throw new RefundError(why, 409);}
  if (!p.user.piWalletId) {throw new RefundError('User has no Pi wallet id on file', 409);}

  const memo = `Va Travel refund ${p.booking?.bookingCode ?? p.id}`.slice(0, 100);
  if (!validateMemo(memo)) {throw new RefundError('Invalid memo', 400);}

  // Atomic claim: exactly one caller proceeds to move money.
  const claim = await prisma.payment.updateMany({
    where: { id: p.id, status: 'completed', refundProcessingAt: null, refundedAt: null },
    data: { refundProcessingAt: new Date() },
  });
  if (claim.count === 0) {throw new RefundError('A refund is already being processed', 409);}

  // The claim is the window where a refund can strand with no record at all: if
  // this process dies before the send returns, refundProcessingAt stays set and
  // nothing says why. Record the claim before any money can move (PAY-4). A
  // failed write must never stop a refund, exactly like the event at :355.
  await prisma.paymentEvent
    .create({
      data: {
        paymentId: p.id,
        fromStatus: 'completed',
        toStatus: 'completed',
        actor: `admin:${adminId}`,
        reason: 'REFUND SEND STARTED',
        metadata: { amount: p.amount, bookingId: p.bookingId ?? null },
      },
    })
    .catch(() => undefined);

  // Set only once Pi's send has RETURNED: from that point the money has moved,
  // whatever happens to the local write afterwards.
  let sent: SendA2UResult | null = null;

  try {
    sent = await sendA2UPayment({
      uid: p.user.piWalletId,
      amount: p.amount,
      memo,
      metadata: { type: 'refund', paymentId: p.id },
    });
    await markRefunded(p.id, p.bookingId, adminId, sent.txid, p.amount, 'a2u');
    await audit(adminId, 'refund_sent_a2u', p.id, { txid: sent.txid, identifier: sent.identifier, network: sent.network });
    return { paymentId: p.id, status: 'refunded' as const, txid: sent.txid };
  } catch (err) {
    if (err instanceof A2UPostSubmitError) {
      // The send may or may not have moved money. KEEP the claim either way, so
      // it can never be sent twice, and record which of the two it is: an event
      // that says "sent on-chain" when the txid is unknown is a false record.
      const known = Boolean(err.txid);
      logger.error(
        `[refund] ${known ? 'SENT BUT NOT CLOSED' : 'SEND RESULT UNKNOWN'} payment=${p.id} txid=${err.txid || 'unknown'} identifier=${err.identifier}`
      );
      await prisma.paymentEvent
        .create({
          data: {
            paymentId: p.id, fromStatus: 'completed', toStatus: 'completed', actor: `admin:${adminId}`,
            reason: known
              ? 'REFUND SENT ON-CHAIN but /complete failed. Complete on Pi by hand, then use mark_manual.'
              : 'REFUND SEND RESULT UNKNOWN, verify on Pi before closing. No txid was returned, so check the app wallet and Pi for this payment identifier before using mark_manual.',
            metadata: known
              ? { txid: err.txid, identifier: err.identifier }
              : { identifier: err.identifier, amount: p.amount, userId: p.userId, bookingId: p.bookingId },
          },
        })
        .catch(() => undefined);
      await audit(
        adminId,
        known ? 'refund_sent_needs_manual_close' : 'refund_send_result_unknown',
        p.id,
        known
          ? { txid: err.txid, identifier: err.identifier }
          : { identifier: err.identifier, amount: p.amount, userId: p.userId, bookingId: p.bookingId }
      );
      throw new RefundError(
        err.txid
          ? `Refund was sent (txid ${err.txid}) but could not be closed on Pi. Use mark_manual with this txid.`
          : `The refund send may have reached Pi but its result is unknown. Check the app wallet for a ${p.amount} Pi transfer to this user before doing anything else, then close it with mark_manual.`,
        502
      );
    }
    if (sent) {
      // The Pi payment went through and this failure came from closing the
      // local record (DB error, or the row was no longer 'completed'). The
      // money HAS moved: KEEP the claim so a retry can never send it again.
      logger.error(`[refund] SENT but NOT RECORDED payment=${p.id} txid=${sent.txid} identifier=${sent.identifier}`);
      await prisma.paymentEvent
        .create({
          data: {
            paymentId: p.id, fromStatus: 'completed', toStatus: 'completed', actor: `admin:${adminId}`,
            reason: 'REFUND SENT ON-CHAIN but the local record could not be closed. Verify on Pi, then use mark_manual with this txid.',
            metadata: { txid: sent.txid, identifier: sent.identifier, error: err instanceof Error ? err.message : String(err) },
          },
        })
        .catch(() => undefined);
      await audit(adminId, 'refund_sent_needs_manual_close', p.id, { txid: sent.txid, identifier: sent.identifier });
      throw new RefundError(`Refund was sent (txid ${sent.txid}) but could not be recorded. Use mark_manual with this txid.`, 502);
    }
    // Nothing reached the chain: release the claim so it can be retried, and
    // record that the claim it is releasing was made (PAY-4).
    await prisma.paymentEvent
      .create({
        data: {
          paymentId: p.id,
          fromStatus: 'completed',
          toStatus: 'completed',
          actor: `admin:${adminId}`,
          reason: 'REFUND SEND FAILED, claim released',
          metadata: {
            error: err instanceof Error ? err.message : String(err),
            amount: p.amount,
            bookingId: p.bookingId ?? null,
          },
        },
      })
      .catch(() => undefined);
    await prisma.payment.updateMany({ where: { id: p.id, refundedAt: null }, data: { refundProcessingAt: null } });
    await audit(adminId, 'refund_send_failed', p.id, { error: err instanceof Error ? err.message : String(err) });
    throw new RefundError('Refund could not be sent; nothing was transferred. You can retry.', 502);
  }
}
