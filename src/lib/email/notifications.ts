import sgMail from '@sendgrid/mail';

import { prisma } from '@/lib/db';
import { logger } from '@/lib/logger';
import { safeError } from '@/lib/log-redact';
import { SUPPORT_EMAIL } from '@/lib/contact';
import { headers } from 'next/headers';
import { baseUrlFrom } from '@/lib/seo/base-url';

/**
 * The canonical base for a link inside an email (beyond the prescription, found
 * while doing PI-6). Both email buttons hardcoded `https://va-pied.vercel.app`,
 * the testnet deployment, so a real person's email pointed them at the other
 * network. It reads the same helper the site's own canonical URLs use.
 *
 * Returns null when there is neither a configured URL nor a request host, and
 * the templates then leave the button out: an email with no link is better than
 * one that sends someone to a host this deployment does not serve.
 */
async function emailBaseUrl(): Promise<string | null> {
  try {
    return baseUrlFrom(await headers());
  } catch {
    return null;
  }
}

/** Escapes text before it is placed inside an HTML email (names, hotel names, ids are user-controlled). */
function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

if (process.env.SENDGRID_API_KEY) {
  sgMail.setApiKey(process.env.SENDGRID_API_KEY);
}

const FROM_EMAIL = process.env.EMAIL_FROM || 'noreply@vatravel.com';

function baseTemplate(content: string): string {
  return `<!DOCTYPE html><html><head><meta charset="utf-8">
  <style>
    body{font-family:Arial,sans-serif;background:#f4f4f4;margin:0;padding:0}
    .wrap{max-width:600px;margin:0 auto;background:#fff}
    .head{background:linear-gradient(135deg,#3b82f6,#a855f7);padding:30px;text-align:center;color:#fff}
    .body{padding:40px 30px}
    .foot{background:#f9fafb;padding:20px;text-align:center;font-size:12px;color:#6b7280}
    .btn{display:inline-block;padding:12px 30px;background:#3b82f6;color:#fff;text-decoration:none;border-radius:8px;margin:20px 0;font-weight:bold}
    .box{background:#f0f9ff;border-left:4px solid #3b82f6;padding:16px;margin:16px 0;border-radius:4px}
  </style></head>
  <body><div class="wrap">
    <div class="head"><h1 style="margin:0">🌍 Va Travel</h1><p style="margin:8px 0 0;opacity:.9">Your Global Travel Companion</p></div>
    <div class="body">${content}</div>
    <div class="foot"><p>© 2026 Va Travel. All rights reserved.</p><p>Powered by Pi Network 🥧</p></div>
  </div></body></html>`;
}

/** A send that hangs is a send that never happened, and nothing knows. */
const EMAIL_TIMEOUT_MS = 10_000;

/** Only the domain: an audit table is not the place for a person's address. */
function redactAddress(address: string): string {
  const domain = address.split('@')[1];
  return domain || 'unknown';
}

/**
 * Sends one email, bounded. Returns whether it actually went out.
 *
 * A failure is recorded as `email_failed` so the cron can retry it: the admin's
 * only signal that a refund was requested is one of these emails, and a silent
 * failure leaves the request invisible to everyone (DATA-9). The record carries
 * `entityId` (the booking code for a refund request) rather than the address, so
 * the retry can rebuild the email without storing who it was for.
 */
async function sendEmail(
  to: string,
  subject: string,
  html: string,
  type: string,
  entityId?: string
): Promise<boolean> {
  if (!process.env.SENDGRID_API_KEY) {
    logger.warn('⚠️ SENDGRID_API_KEY not set — email skipped:', type);
    return false;
  }

  const sent = await Promise.race([
    sgMail
      .send({ to, from: FROM_EMAIL, subject, html })
      .then(() => true)
      .catch((error) => {
        logger.error('❌ Email failed:', type, safeError(error));
        return false;
      }),
    new Promise<boolean>((resolve) => setTimeout(() => resolve(false), EMAIL_TIMEOUT_MS)),
  ]);

  if (sent) {
    logger.log('✅ Email sent:', type);
    return true;
  }

  try {
    await prisma.auditLog.create({
      data: {
        action: 'email_failed',
        entityType: 'email',
        entityId: entityId ?? type,
        changes: JSON.stringify({ type, to: redactAddress(to), subject, at: new Date().toISOString() }),
      },
    });
  } catch (error) {
    // The send already failed; a failed record must not fail the request too.
    logger.warn('could not record a failed email:', type, safeError(error));
  }
  return false;
}

export async function sendBookingConfirmation(
  to: string, bookingId: string, hotelName: string, userName: string, checkIn: string, checkOut: string, amount: number
): Promise<void> {
  const base = await emailBaseUrl();
  const html = baseTemplate(`
    <h2>Pi Payment Received</h2>
    <p>Dear <strong>${escapeHtml(userName)}</strong>,</p>
    <p>Your Pi payment was processed. This confirms the payment only; it does not confirm a reservation with a hotel or supplier.</p>
    <div class="box">
      <p><strong>Hotel:</strong> ${escapeHtml(hotelName)}</p>
      <p><strong>Check-in:</strong> ${escapeHtml(checkIn)}</p>
      <p><strong>Check-out:</strong> ${escapeHtml(checkOut)}</p>
      <p><strong>Amount:</strong> π ${amount}</p>
      <p><strong>Booking ID:</strong> ${escapeHtml(bookingId)}</p>
    </div>
    ${base ? `<p style="text-align:center">
      <a href="${base}/en/dashboard" class="btn">View My Bookings</a>
    </p>` : ''}
    <p>Thank you for choosing Va Travel! 🌍</p>
  `);
  await sendEmail(to, 'Pi Payment Received — Va Travel', html, 'booking_confirmation');
}

export async function sendPaymentConfirmation(
  to: string, amount: number, userName: string, txid?: string
): Promise<void> {
  const html = baseTemplate(`
    <h2>💰 Payment Successful!</h2>
    <p>Dear <strong>${escapeHtml(userName)}</strong>,</p>
    <div class="box">
      <p><strong>Amount:</strong> π ${amount}</p>
      ${txid ? `<p><strong>Transaction:</strong> ${escapeHtml(txid.slice(0, 16))}...</p>` : ''}
    </div>
    <p>Your Pi payment was processed successfully on the blockchain.</p>
  `);
  await sendEmail(to, '💳 Payment Confirmed — Va Travel', html, 'payment_confirmation');
}

export async function sendWelcomeEmail(to: string, userName: string): Promise<void> {
  const base = await emailBaseUrl();
  const html = baseTemplate(`
    <h2>Welcome to Va Travel! 🌍</h2>
    <p>Dear <strong>${escapeHtml(userName)}</strong>,</p>
    <p>Welcome to Va Travel, an early-stage trip-planning project with Pi Network sign-in. Hotel bookings are not open yet.</p>
    <div class="box">
      <p>Explore destinations and get trip-planning ideas from the AI assistant.</p>
      <p>Hotel reservations and payments are not currently available.</p>
    </div>
    ${base ? `<p style="text-align:center">
      <a href="${base}" class="btn">Start Exploring 🚀</a>
    </p>` : ''}
  `);
  await sendEmail(to, '🌍 Welcome to Va Travel!', html, 'welcome');
}

export async function sendBookingCancellation(
  to: string, bookingId: string, userName: string, note?: string
): Promise<void> {
  const html = baseTemplate(`
    <h2>Booking Cancelled</h2>
    ${note ? `<p>${escapeHtml(note)}</p>` : ''}
    <p>Dear <strong>${escapeHtml(userName)}</strong>,</p>
    <p>Your booking record <strong>${escapeHtml(bookingId.slice(0, 8))}...</strong> was cancelled in Va Travel.</p>
    <p>This email does not confirm a refund. For help with an existing payment or refund request, contact <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>.</p>
  `);
  await sendEmail(to, 'Booking Cancelled — Va Travel', html, 'booking_cancellation');
}

/**
 * Notifies the site admin (ADMIN_EMAIL) that a paid booking's user has
 * requested a refund. This app has no automated Pi refund (App-to-User
 * payment) wired up — that requires the app's own funded Pi wallet and
 * its private seed, which only Marwan can provide, plus a deliberate
 * decision to let server code spend real Pi autonomously. Until that
 * exists, refunds on paid bookings are a tracked, actionable request
 * instead of a dead end: the booking is marked `refund_requested` and
 * this email gives whoever processes it everything needed to send the
 * Pi manually from the Pi Wallet app.
 */
export async function sendRefundRequestEmail(
  adminEmail: string,
  details: {
    bookingId: string; bookingCode: string; itemName: string;
    userEmail: string; userName: string; userPiWalletId?: string | null;
    amount: number; currency: string; piTxid?: string | null;
  }
): Promise<boolean> {
  const html = baseTemplate(`
    <h2>⚠️ Refund Requested — Action Needed</h2>
    <p><strong>${escapeHtml(details.userName)}</strong> (${escapeHtml(details.userEmail)}) requested a refund for a paid booking.</p>
    <table style="width:100%;border-collapse:collapse;margin:1rem 0">
      <tr><td style="padding:6px 0;color:#6b7280">Booking code</td><td style="padding:6px 0"><strong>${escapeHtml(details.bookingCode)}</strong></td></tr>
      <tr><td style="padding:6px 0;color:#6b7280">Item</td><td style="padding:6px 0">${escapeHtml(details.itemName)}</td></tr>
      ${details.currency === 'PI' && details.amount > 0 ? `<tr><td style="padding:6px 0;color:#6b7280">Pi amount</td><td style="padding:6px 0"><strong>π ${details.amount}</strong></td></tr>` : ''}
      ${details.userPiWalletId ? `<tr><td style="padding:6px 0;color:#6b7280">User's Pi wallet (uid)</td><td style="padding:6px 0">${escapeHtml(details.userPiWalletId)}</td></tr>` : ''}
      ${details.piTxid ? `<tr><td style="padding:6px 0;color:#6b7280">Original payment txid</td><td style="padding:6px 0">${escapeHtml(details.piTxid)}</td></tr>` : ''}
    </table>
    <p>This needs to be refunded from the Pi Wallet, then recorded with mark_manual (automatic sending only runs when REFUNDS_AUTO_SEND is on).</p>
  `);
  return sendEmail(
    adminEmail,
    `Refund requested — ${details.bookingCode}`,
    html,
    'refund_request',
    details.bookingCode
  );
}

export async function sendPasswordResetEmail(
  to: string, userName: string, resetUrl: string
): Promise<void> {
  const html = baseTemplate(`
    <h2>Reset your password</h2>
    <p>Dear <strong>${escapeHtml(userName)}</strong>,</p>
    <p>We received a request to reset your Va Travel password. This link expires in 1 hour and can only be used once.</p>
    <p style="text-align:center">
      <a href="${escapeHtml(resetUrl)}" class="btn">Reset Password</a>
    </p>
    <p style="font-size:13px;color:#6b7280">If you didn't request this, you can safely ignore this email — your password will not be changed.</p>
  `);
  await sendEmail(to, 'Reset your Va Travel password', html, 'password_reset');
}

const notifications = {
  sendBookingConfirmation,
  sendPaymentConfirmation,
  sendWelcomeEmail,
  sendBookingCancellation,
  sendRefundRequestEmail,
  sendPasswordResetEmail,
};

export default notifications;
