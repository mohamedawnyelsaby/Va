// src/lib/email/retry.ts
//
// The refund-request email is the admin's only signal that someone asked for
// their money back. A send that times out is now recorded (DATA-9), and this is
// the sweep that picks the record up: one retry per failed email, keyed on the
// booking code, with the retry marker written BEFORE the send so a second run
// can never send the same email twice.
import { prisma } from '@/lib/db';
import { logger } from '@/lib/logger';
import { safeError } from '@/lib/log-redact';
import { sendRefundRequestEmail } from './notifications';

/** A failed send is retried once it is this old: a momentary SendGrid blip is not a retry storm. */
export const EMAIL_RETRY_AFTER_MS = 5 * 60 * 1000;
/** Per run. The cron already has a time budget, and a backlog drains over runs. */
export const EMAIL_RETRY_LIMIT = 5;

/**
 * Re-sends refund-request emails that failed, and returns how many it attempted.
 * Returns 0 without touching anything when ADMIN_EMAIL is not configured: there
 * is nobody to send to, and the booking path already records that case.
 */
export async function retryFailedEmails(now: Date = new Date()): Promise<number> {
  const adminEmail = process.env.ADMIN_EMAIL;
  if (!adminEmail) {return 0;}

  const cutoff = new Date(now.getTime() - EMAIL_RETRY_AFTER_MS);
  const failed = await prisma.auditLog.findMany({
    where: { action: 'email_failed', entityType: 'email', createdAt: { lt: cutoff } },
    orderBy: { createdAt: 'asc' },
    take: EMAIL_RETRY_LIMIT * 4,
  });
  if (failed.length === 0) {return 0;}

  const alreadyRetried = new Set(
    (
      await prisma.auditLog.findMany({
        where: { action: 'email_retried', entityType: 'email' },
        select: { entityId: true },
      })
    ).map((row) => row.entityId)
  );

  let attempted = 0;
  for (const row of failed) {
    if (attempted >= EMAIL_RETRY_LIMIT) {break;}
    const bookingCode = row.entityId;
    if (!bookingCode || alreadyRetried.has(bookingCode)) {continue;}

    let recorded: { type?: string; attempts?: number } = {};
    try {
      recorded = JSON.parse(row.changes ?? '{}') as { type?: string; attempts?: number };
    } catch {
      continue;
    }
    // Only the refund request is rebuilt here: it is the one whose loss leaves a
    // person's money request invisible.
    if (recorded.type !== 'refund_request') {continue;}

    const booking = await prisma.booking.findUnique({
      where: { bookingCode },
      include: { user: true },
    });
    if (!booking) {continue;}

    // Marker first: a run that dies mid-send must not send twice next time.
    try {
      await prisma.auditLog.create({
        data: {
          action: 'email_retried',
          entityType: 'email',
          entityId: bookingCode,
          changes: JSON.stringify({ at: new Date().toISOString() }),
        },
      });
    } catch (error) {
      logger.warn('[email retry] could not write the retry marker:', safeError(error));
      continue;
    }

    const payment = await prisma.payment.findFirst({
      where: { bookingId: booking.id, status: 'completed', currency: 'PI' },
      orderBy: { createdAt: 'desc' },
    });

    attempted++;
    const sent = await sendRefundRequestEmail(adminEmail, {
      bookingId: booking.id,
      bookingCode: booking.bookingCode,
      itemName: booking.itemName,
      userEmail: booking.user.email,
      userName: booking.user.name || booking.user.email,
      userPiWalletId: booking.user.piWalletId,
      amount: payment?.amount ?? 0,
      currency: 'PI',
      piTxid: payment?.piTxid,
    });

    if (!sent) {
      try {
        await prisma.auditLog.create({
          data: {
            action: 'email_failed',
            entityType: 'email',
            entityId: `${bookingCode}:attempt-${(recorded.attempts ?? 1) + 1}`,
            changes: JSON.stringify({
              type: 'refund_request',
              to: adminEmail.split('@')[1] || 'unknown',
              subject: `Refund requested — ${bookingCode}`,
              at: new Date().toISOString(),
              attempts: (recorded.attempts ?? 1) + 1,
            }),
          },
        });
      } catch (error) {
        logger.warn('[email retry] could not record the second failure:', safeError(error));
      }
    }
  }

  return attempted;
}
