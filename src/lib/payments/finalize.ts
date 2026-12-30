// src/lib/payments/finalize.ts
// The ONE place where a payment becomes 'completed'.
//
// Used by both POST /api/payments/pi/complete and the Pi webhook, so a payment
// is finalised (booking confirmed + cashback credited) EXACTLY ONCE even when
// both fire, or when the same request is sent twice concurrently: the state
// transition is a single atomic `updateMany` guarded by the current status,
// and cashback is only credited by the caller whose update actually matched.

import type { Prisma } from '@prisma/client';
import { prisma, TX_MAX_WAIT_MS, TX_TIMEOUT_MS } from '@/lib/db';
import { CASHBACK_RATE, roundPi } from '@/lib/pricing';
import { transitionPayment, type PaymentStatus } from '@/lib/payments/state-machine';

export interface FinalizeResult {
  /** true only for the single caller that performed the transition */
  finalized: boolean;
  cashback: number;
}

export async function finalizePayment(params: {
  paymentId: string;
  txid: string;
  requestId: string;
  /** statuses the payment may be moved to 'completed' from */
  allowedFrom: string[];
  source: 'client' | 'webhook' | 'recover' | 'reconcile';
}): Promise<FinalizeResult> {
  const { paymentId, txid, requestId, allowedFrom, source } = params;

  return prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    // A txid can only ever settle ONE payment.
    const txidReused = await tx.payment.findFirst({
      where: { piTxid: txid, id: { not: paymentId } },
      select: { id: true },
    });
    if (txidReused) {
      throw new Error('TXID_ALREADY_USED');
    }

    const payment = await tx.payment.findUnique({
      where: { id: paymentId },
      select: { id: true, userId: true, bookingId: true, amount: true, metadata: true },
    });
    if (!payment) {
      throw new Error('PAYMENT_NOT_FOUND');
    }

    // Atomic compare-and-set. Only one concurrent caller can win this.
    //
    // The state machine requires approved -> completed. If our DB is still
    // 'pending'/'created' (e.g. the approve call's DB write was lost) but Pi
    // has already verified the transaction, record the missed approval first,
    // in the same transaction, so the history stays truthful.
    const lagging = allowedFrom.filter((s): s is PaymentStatus => s === 'pending' || s === 'created');
    if (lagging.length > 0) {
      await transitionPayment(tx, {
        paymentId,
        from: lagging,
        to: 'approved',
        actor: source,
        reason: 'Approval recorded late: Pi reported a verified transaction',
      });
    }
    if (!allowedFrom.includes('approved') && lagging.length === 0) {
      return { finalized: false, cashback: 0 };
    }
    const claimed = await transitionPayment(tx, {
      paymentId,
      from: ['approved'],
      to: 'completed',
      actor: source,
      data: { piTxid: txid },
      metadata: { txid, requestId },
    });
    if (!claimed) {
      return { finalized: false, cashback: 0 };
    }

    const cashback = roundPi(payment.amount * CASHBACK_RATE);

    // Atomic merge, never read-spread-write: a review marker written by a
    // concurrent reconcile pass has to survive this completion (PAY-14).
    await tx.$executeRaw`UPDATE "Payment" SET metadata = COALESCE(metadata, '{}'::jsonb) || ${JSON.stringify({
      completedAt: new Date().toISOString(),
      txid,
      cashback,
      requestId,
      completedVia: source,
    })}::jsonb WHERE id = ${paymentId}`;

    if (payment.bookingId) {
      await tx.booking.update({
        where: { id: payment.bookingId },
        data: { status: 'confirmed', paymentStatus: 'paid' },
      });
    }

    // The wallet balance is a credit nothing can spend yet, and cashback is
    // switched off, so there is nothing to credit. Writing an increment of 0 on
    // every completed payment is a promise the app cannot keep (PAY-12).
    if (cashback > 0) {
      await tx.user.update({
        where: { id: payment.userId },
        data: { piBalance: { increment: cashback } },
      });
    }

    return { finalized: true, cashback };
  }, { maxWait: TX_MAX_WAIT_MS, timeout: TX_TIMEOUT_MS });
}
