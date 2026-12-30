// src/app/api/payments/pi/create/route.ts
//
// Creates the internal Payment row for a booking.
// - Requires a real session and ownership of the booking.
// - The amount is derived ONLY from the booking stored in the database
//   (converted to Pi on the server). Neither `amount` nor `memo` is read from
//   the request body.
// - A booking that is cancelled, already paid, or free cannot be paid.
// - Calling this twice for the same booking reuses the pending payment
//   instead of piling up duplicates.
// - Optional `Idempotency-Key` header: the same key (per user + booking)
//   always returns the same payment, so a retried request can never create a
//   second financial record.
// - A booking with a created / approved / completed payment can't get another.
// - Defence in depth: the database enforces ONE active payment per booking
//   (partial unique index, prisma/manual-migrations/004); a lost race
//   surfaces as P2002 and is answered with the winner instead of a 500.

import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { checkRateLimit } from '@/lib/rate-limit';
import { requireUser } from '@/lib/auth/guards';
import { prisma, TX_MAX_WAIT_MS, TX_TIMEOUT_MS } from '@/lib/db';
import { logger } from '@/lib/logger';
import { safeError } from '@/lib/log-redact';
import { captureException } from '@/lib/monitoring/sentry';
import { toPiAmount, resolveNightlyPrice } from '@/lib/pricing';
import { roomStillAvailable } from '@/lib/bookings/hold';
import { checkInIsTooOld } from '@/lib/api-utils';
import { validateMemo, validatePaymentAmount } from '@/lib/pi-network/platform-api';
import { isActiveStatus } from '@/lib/payments/state-machine';

const bodySchema = z.object({
  bookingId: z.string().min(1).max(64),
  /** The amount the page showed the person. Optional: an older client omits it. */
  expectedAmount: z.number().positive().optional(),
});
const IDEMPOTENCY_KEY = /^[A-Za-z0-9_-]{8,100}$/;

function isUniqueViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: string }).code === 'P2002';
}

// Pi calls these during checkout and expects a quick answer, but Pi's own API
// can be slow on the first request. Without this, Vercel's short default
// limit can cut the request off mid-payment.
export const maxDuration = 30;

export async function POST(request: NextRequest) {
  const limited = await checkRateLimit(request, 'paymentIp');
  if (limited) {return limited;}

  try {
    const guard = await requireUser();
    if ('response' in guard) {return guard.response;}
    const { userId } = guard;
    const userLimited = await checkRateLimit(request, 'payment', userId);
    if (userLimited) {return userLimited;}

    const { bookingId, expectedAmount } = bodySchema.parse(await request.json().catch(() => null));

    const rawKey = request.headers.get('idempotency-key');
    if (rawKey !== null && !IDEMPOTENCY_KEY.test(rawKey)) {
      return NextResponse.json({ error: 'Invalid Idempotency-Key' }, { status: 400 });
    }
    // Scoped to the user so keys can't collide or be probed across accounts.
    const idempotencyKey = rawKey ? `${userId}:${bookingId}:${rawKey}` : null;

    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: { payments: true },
    });

    if (!booking) {
      return NextResponse.json({ error: 'Booking not found' }, { status: 404 });
    }
    if (booking.userId !== userId) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    // The catalogue is closed (see middleware.ts): every property in this
    // deployment is template data, so a payment started here would move real Pi
    // for a room nobody can honour. Placed after the ownership checks on
    // purpose, so the refusal cannot be used to probe whose booking this is.
    if (process.env.CATALOG_OPEN !== 'true') {
      return NextResponse.json(
        { error: 'Payments are closed until real listings are available' },
        { status: 409 }
      );
    }


    // Replay of an earlier request with the same key: same answer, no new row.
    if (idempotencyKey) {
      const replay = booking.payments.find(
        (p: { idempotencyKey?: string | null }) => p.idempotencyKey === idempotencyKey
      );
      if (replay) {
        const meta = (replay.metadata ?? {}) as { memo?: string };
        return NextResponse.json({
          paymentId: replay.id,
          amount: replay.amount,
          memo: meta.memo ?? `Va Travel - ${booking.itemName}`.slice(0, 100),
          bookingId,
          replayed: true,
        });
      }
    }

    if (booking.status !== 'pending' || booking.paymentStatus !== 'unpaid') {
      return NextResponse.json(
        { error: 'This booking cannot be paid in its current state' },
        { status: 409 }
      );
    }
    // A stay whose check-in has already passed can no longer be sold (see
    // POST /api/bookings), so it must not be paid for either. Without this a
    // booking left behind in 'pending' could be paid days later, for nights the
    // guest has already missed - and the refund path refuses exactly those.
    if (checkInIsTooOld(booking.startDate)) {
      return NextResponse.json({ error: 'This stay has already started' }, { status: 409 });
    }
    // Only a still-unlinked 'pending' payment may be reused; any other active
    // payment (created / approved / completed) means this booking is taken.
    if (
      booking.payments.some(
        (p: { status: string }) => isActiveStatus(p.status) && p.status !== 'pending'
      )
    ) {
      return NextResponse.json({ error: 'Booking already has an active payment' }, { status: 409 });
    }

    // The room was held when the booking was made, and the hold is what the
    // person is paying for. It can expire, or the last room can be sold to
    // someone else in between, so the same locked aggregate the booking path
    // runs is run here before anything is charged, excluding this booking's own
    // row (DATA-1).
    if (booking.itemType === 'hotel' && booking.hotelId && booking.endDate) {
      const hotel = await prisma.hotel.findUnique({
        where: { id: booking.hotelId },
        select: { roomTypes: true, pricePerNight: true },
      });
      if (!hotel) {
        return NextResponse.json({ error: 'This room is no longer available' }, { status: 409 });
      }
      const room = resolveNightlyPrice(hotel, booking.roomType ?? undefined);
      const hotelRoomTotal = room.totalRooms ?? 1;

      const fits = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${booking.hotelId}))`;
        return roomStillAvailable(tx, {
          hotelId: booking.hotelId as string,
          roomType: room.roomType,
          bookingId: booking.id,
          rooms: booking.rooms ?? 1,
          startDate: booking.startDate,
          endDate: booking.endDate as Date,
          totalRooms: hotelRoomTotal,
        });
      }, { maxWait: TX_MAX_WAIT_MS, timeout: TX_TIMEOUT_MS });

      if (!fits) {
        return NextResponse.json({ error: 'This room is no longer available' }, { status: 409 });
      }
    }

    const paymentAmount = toPiAmount(booking.totalPrice, booking.currency);

    // The page and the server compute the Pi amount separately, so a rate change
    // between the quote and the click would charge a different number from the
    // one the person agreed to. The client says what it showed; when that no
    // longer matches, nothing is created and the page can ask again (PAY-7).
    if (typeof expectedAmount === 'number' && Math.abs(expectedAmount - paymentAmount) > 1e-9) {
      return NextResponse.json(
        { error: 'The Pi price changed. Review the total and confirm again.', amount: paymentAmount },
        { status: 409 }
      );
    }
    if (!(paymentAmount > 0) || !validatePaymentAmount(paymentAmount)) {
      return NextResponse.json({ error: 'Nothing to pay for this booking' }, { status: 400 });
    }

    const memo = `Va Travel - ${booking.itemName}`.slice(0, 100);
    if (!validateMemo(memo)) {
      return NextResponse.json({ error: 'Invalid payment memo' }, { status: 400 });
    }

    // Reuse a not-yet-linked pending payment for this booking.
    const reusable = booking.payments.find((p: { status: string; piPaymentId: string | null; idempotencyKey?: string | null }) => p.status === 'pending' && !p.piPaymentId);
    const payment = reusable
      ? await prisma.payment.update({
          where: { id: reusable.id },
          data: {
            amount: paymentAmount,
            ...(idempotencyKey && !reusable.idempotencyKey ? { idempotencyKey } : {}),
            metadata: {
              memo,
              createdAt: new Date().toISOString(),
              fiatAmount: booking.totalPrice,
              fiatCurrency: booking.currency,
            },
          },
        })
      : await prisma.payment.create({
          data: {
            userId,
            bookingId,
            amount: paymentAmount,
            currency: 'PI',
            method: 'pi_network',
            status: 'pending',
            ...(idempotencyKey ? { idempotencyKey } : {}),
            metadata: {
              memo,
              createdAt: new Date().toISOString(),
              fiatAmount: booking.totalPrice,
              fiatCurrency: booking.currency,
            },
          },
        });

    return NextResponse.json({
      paymentId: payment.id,
      amount: paymentAmount,
      memo,
      bookingId,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.errors[0].message }, { status: 400 });
    }
    if (isUniqueViolation(error)) {
      // Lost a race against another request for the same booking / key.
      return NextResponse.json(
        { error: 'A payment for this booking is already in progress' },
        { status: 409 }
      );
    }
    if (error instanceof Error && error.message.startsWith('PI_PER_')) {
      // Missing conversion rate for this currency: surfaced loudly so it gets
      // fixed immediately, and the user gets a clear reason instead of a
      // generic 500.
      logger.error('Create Pi payment error: missing conversion rate:', error.message);
      captureException(error, { context: 'payments/pi/create - missing PI_PER_ rate' });
      return NextResponse.json(
        { error: 'Pi payments are temporarily unavailable for this currency. Please try again later.' },
        { status: 503 }
      );
    }
    console.error('Create Pi payment error:', safeError(error));
    return NextResponse.json({ error: 'Failed to create payment' }, { status: 500 });
  }
}
