// src/lib/payments/stuck-clock.ts
//
// "How long has this payment been stuck?" — asked by the stuck-payment rule in
// reconcile.ts (an approved payment with no transaction is closed out after
// STUCK_AFTER_MS) and by the cron's review marker.
//
// The answer must not come from Payment.updatedAt. The cron claims each payment
// with an atomic updateMany that writes updatedAt, so measuring the threshold
// against that column resets the clock on every pass: at the current daily
// schedule the previous touch happens to be a day old, but any schedule faster
// than the threshold (or two passes inside the same hour) pushes the clock
// forward before the threshold is read, the rule never fires, and an approved
// payment with no transaction stays open on Pi forever — blocking that user's
// next payment.
//
// The clock is therefore the newest status-change event for the payment.
// PaymentEvent rows are written by transitionPayment (the only writer of a
// payment's status) and by nothing in the sweep, so no sweep can move them.
// When a payment has no event (rows created directly as 'approved' by older
// code), the row's own createdAt is the anchor.
//
// updatedAt is used only when that read fails, and it is safe as a fallback:
// the claim can only move updatedAt forward, so the fallback is never earlier
// than the real anchor and can only delay a close-out, never cause one.

import { prisma } from '@/lib/db';
import { logger } from '@/lib/logger';

/** Statuses a payment enters and then waits in, before it is settled. */
const SETTLEABLE_STATUSES = ['pending', 'created', 'approved'];

export interface StuckClockPayment {
  id: string;
  updatedAt: Date;
}

/**
 * When the payment entered the status it is in now. Never before its creation
 * and never after the last write to the row.
 */
export async function paymentStuckSince(payment: StuckClockPayment): Promise<Date> {
  try {
    const row = await prisma.payment.findUnique({
      where: { id: payment.id },
      select: {
        createdAt: true,
        events: {
          where: { toStatus: { in: SETTLEABLE_STATUSES } },
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: { createdAt: true },
        },
      },
    });
    if (row) {return row.events[0]?.createdAt ?? row.createdAt;}
  } catch (err) {
    // The clock must not throw out of a reconcile pass: falling back to
    // updatedAt can only make the threshold later, never earlier.
    logger.warn('[payments/stuck-clock] could not read the payment history:', err instanceof Error ? err.message : err);
  }
  return payment.updatedAt;
}
