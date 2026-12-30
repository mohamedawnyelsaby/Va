// src/app/api/bookings/route.ts
//
// SECURITY / CORRECTNESS FIXES
// - No more shared "guest@pi.network" user. Every booking belongs to a real
//   authenticated user. (Previously any anonymous visitor could LIST and
//   CANCEL every guest's bookings, and those bookings could never be paid.)
// - The price is computed ONLY on the server: nightly room price x nights x
//   rooms + tax (same formula the UI displays). It used to charge just
//   `pricePerNight`, ignoring nights/rooms/room type, while the UI showed a
//   different total. Restaurants were free.
// - `itemName` comes from the database, not from the client.
// - Dates are validated; pagination is clamped; validation errors return 400.
// - Re-opening the booking page reuses a recent identical pending booking
//   instead of creating a new one on every page load.

import type { Prisma } from '@prisma/client';
import { NextRequest, NextResponse } from 'next/server';
import { runAfterResponse } from '@/lib/after-response';
import { z } from 'zod';
import { prisma, TX_MAX_WAIT_MS, TX_TIMEOUT_MS } from '@/lib/db';
import { requireUser } from '@/lib/auth/guards';
import { checkRateLimit } from '@/lib/rate-limit';
import { parsePagination, checkInIsTooOld } from '@/lib/api-utils';
import { logger } from '@/lib/logger';
import { safeError } from '@/lib/log-redact';
import { captureException } from '@/lib/monitoring/sentry';
import { sendRefundRequestEmail } from '@/lib/email/notifications';
import { transitionPayment } from '@/lib/payments/state-machine';
import { cancelPayment, getPayment } from '@/lib/pi-network/platform-api';
import { computeHotelTotal, countNights, resolveNightlyPrice, toPiAmount } from '@/lib/pricing';
import { PENDING_HOLD_MS } from '@/lib/bookings/hold';
import { isRealListing } from '@/lib/catalog';

const MAX_STAY_NIGHTS = 60;
const REUSE_WINDOW_MS = 30 * 60 * 1000;
// How long an unpaid pending booking keeps its rooms reserved.
// Max simultaneous unpaid (pending) bookings per user.
const MAX_OPEN_HOLDS_PER_USER = 10;

class SoldOutError extends Error {
  constructor(public readonly left: number) {
    super('SOLD_OUT');
  }
}

const createBookingSchema = z.object({
  type: z.enum(['hotel', 'attraction', 'restaurant']),
  itemId: z.string().min(1).max(64),
  startDate: z.string().datetime(),
  endDate: z.string().datetime().optional(),
  checkInDate: z.string().datetime().optional(),
  checkOutDate: z.string().datetime().optional(),
  guests: z.number().int().min(1).max(20),
  rooms: z.number().int().min(1).max(10).optional(),
  roomType: z.string().max(100).optional(),
  specialRequests: z.string().max(500).optional(),
});

const cancelSchema = z.object({
  bookingId: z.string().min(1).max(64),
  reason: z.string().trim().max(500).optional(),
});

/* ===============================
   GET – User bookings
================================ */

export async function GET(request: NextRequest) {
  try {
    const guard = await requireUser();
    if ('response' in guard) {return guard.response;}
    const { userId } = guard;
    const limited = await checkRateLimit(request, 'search', `bookings-get:${userId}`);
    if (limited) {return limited;}

    const { searchParams } = new URL(request.url);
    const { page, limit, skip } = parsePagination(searchParams, 10, 50);

    const [bookings, total] = await Promise.all([
      prisma.booking.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        include: {
          payments: {
            select: { status: true, amount: true, piTxid: true, createdAt: true },
          },
        },
      }),
      prisma.booking.count({ where: { userId } }),
    ]);

    return NextResponse.json({
      bookings,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  } catch (error) {
    console.error('Get bookings error:', safeError(error));
    return NextResponse.json({ error: 'Failed to fetch bookings' }, { status: 500 });
  }
}

/* ===============================
   POST – Create booking (Pi only)
================================ */

export async function POST(request: NextRequest) {
  try {
    const guard = await requireUser();
    if ('response' in guard) {return guard.response;}
    const { userId } = guard;
    const limited = await checkRateLimit(request, 'payment', `bookings-post:${userId}`);
    if (limited) {return limited;}

    const data = createBookingSchema.parse(await request.json().catch(() => null));

    // Unpaid bookings hold rooms for PENDING_HOLD_MS. Cap how many a single
    // user can hold at once so one account can't lock a hotel's inventory.
    const openHolds = await prisma.booking.count({
      where: {
        userId,
        status: 'pending',
        createdAt: { gt: new Date(Date.now() - PENDING_HOLD_MS) },
      },
    });
    if (openHolds >= MAX_OPEN_HOLDS_PER_USER) {
      return NextResponse.json(
        { error: 'Too many unpaid bookings. Please complete or cancel one first.' },
        { status: 429 }
      );
    }

    const startDate = new Date(data.checkInDate ?? data.startDate);
    const endDateRaw = data.checkOutDate ?? data.endDate;
    const endDate = endDateRaw ? new Date(endDateRaw) : undefined;

    // Allow "today" in any timezone: only reject dates before yesterday (UTC).
    // The payment route applies the same boundary before it takes money.
    if (checkInIsTooOld(startDate)) {
      return NextResponse.json({ error: 'Start date is in the past' }, { status: 400 });
    }

    // A stay that is already over cannot be sold: nobody can honour it, and the
    // refund path is manual.
    if (endDate && endDate.getTime() <= Date.now()) {
      return NextResponse.json({ error: 'This stay has already ended' }, { status: 400 });
    }

    // Attractions and restaurants have no checkout, so they cannot be booked.
    if (data.type !== 'hotel') {
      return NextResponse.json({ error: 'This item cannot be booked' }, { status: 404 });
    }

    let itemName = '';
    let currency = 'USD';
    let totalPrice = 0;
    let nights: number | undefined;
    let nightlyPrice: number | undefined;
    let roomTypeLabel: string | undefined;
    let hotelRoomTotal = 0;
    const relation: { hotelId?: string; attractionId?: string; restaurantId?: string } = {};

    if (data.type === 'hotel') {
      if (!endDate || endDate <= startDate) {
        return NextResponse.json(
          { error: 'Check-out must be after check-in' },
          { status: 400 }
        );
      }
      nights = countNights(startDate, endDate);
      if (nights > MAX_STAY_NIGHTS) {
        return NextResponse.json(
          { error: `Maximum stay is ${MAX_STAY_NIGHTS} nights` },
          { status: 400 }
        );
      }

      const hotel = await prisma.hotel.findUnique({
        where: { id: data.itemId },
        select: { name: true, pricePerNight: true, roomTypes: true, currency: true, supplier: true, externalRef: true },
      });
      if (!hotel) {
        return NextResponse.json({ error: 'Hotel not found' }, { status: 404 });
      }

      // Demo catalogue rows have no supplier and no external reference, so no
      // property exists to honour the booking.
      if (!isRealListing(hotel)) {
        return NextResponse.json({ error: 'This hotel is not available to book' }, { status: 409 });
      }

      const room = resolveNightlyPrice(hotel, data.roomType);
      roomTypeLabel = room.roomType;
      // Unknown inventory means one room: never infinite.
      hotelRoomTotal = room.totalRooms ?? 1;
      nightlyPrice = room.price;
      totalPrice = computeHotelTotal({
        nightlyPrice: room.price,
        nights,
        rooms: data.rooms ?? 1,
      });
      itemName = hotel.name;
      currency = hotel.currency;
      relation.hotelId = data.itemId;
    }

    const requiresPayment = totalPrice > 0;
    const piAmount = requiresPayment ? toPiAmount(totalPrice, currency) : 0;

    // Reuse an identical, recent, still-unpaid booking (page refresh / retry).
    //
    // The room type is part of "identical": this branch rewrites roomType,
    // totalPrice and itemName on the row it finds, and it runs before the
    // advisory lock and the inventory check, so a reuse that matched a different
    // room type would silently reprice an open tab's booking and take a room of
    // a type whose availability was never counted. Same room type only, which
    // leaves the row holding exactly the inventory it already held.
    if (requiresPayment) {
      const existing = await prisma.booking.findFirst({
        where: {
          userId,
          itemId: data.itemId,
          itemType: data.type,
          status: 'pending',
          paymentStatus: 'unpaid',
          roomType: roomTypeLabel,
          startDate,
          endDate: endDate ?? null,
          guests: data.guests,
          rooms: data.rooms ?? 1,
          createdAt: { gt: new Date(Date.now() - REUSE_WINDOW_MS) },
        },
        orderBy: { createdAt: 'desc' },
      });

      if (existing) {
        const refreshed = await prisma.booking.update({
          where: { id: existing.id },
          data: { totalPrice, currency, itemName, roomType: roomTypeLabel },
        });
        return NextResponse.json(
          { ...refreshed, piAmount, nights, nightlyPrice, roomType: roomTypeLabel },
          { status: 200 }
        );
      }
    }

    const bookingData = {
      userId,
      itemId: data.itemId,
      itemType: data.type,
      itemName,
      startDate,
      endDate,
      roomType: roomTypeLabel,
      checkInDate: data.type === 'hotel' ? startDate : undefined,
      checkOutDate: data.type === 'hotel' ? endDate : undefined,
      guests: data.guests,
      rooms: data.rooms ?? 1,
      totalPrice,
      currency,
      // Nothing is ever "confirmed" here: no supplier has accepted it yet.
      status: 'pending',
      paymentStatus: requiresPayment ? 'unpaid' : 'not_required',
      paymentMethod: requiresPayment ? 'pi_network' : null,
      specialRequests: data.specialRequests,
      ...relation,
    };

    // Overbooking protection. Inventory comes from the room type's `totalRooms`
    // and defaults to 1 when it is not declared, so the guard is always armed.
    //
    // - The check and the insert run in ONE transaction behind a per-hotel
    //   advisory lock, so two simultaneous requests can't both see "1 room
    //   left" and both succeed.
    // - An unpaid `pending` booking only holds inventory for
    //   PENDING_HOLD_MS; abandoned checkouts no longer block a room forever.
    let booking;
    if (data.type === 'hotel' && endDate && hotelRoomTotal > 0) {
      const requestedRooms = data.rooms ?? 1;
      const holdCutoff = new Date(Date.now() - PENDING_HOLD_MS);
      try {
        booking = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${data.itemId}))`;
          const overlapping = await tx.booking.aggregate({
            where: {
              hotelId: data.itemId,
              roomType: roomTypeLabel,
              startDate: { lt: endDate },
              endDate: { gt: startDate },
              OR: [
                { status: { in: ['confirmed', 'refund_requested'] } },
                { status: 'pending', paymentStatus: 'processing' },
                { status: 'pending', createdAt: { gt: holdCutoff } },
              ],
            },
            _sum: { rooms: true },
          });
          const alreadyBooked = overlapping._sum.rooms ?? 0;
          if (alreadyBooked + requestedRooms > hotelRoomTotal) {
            throw new SoldOutError(Math.max(0, hotelRoomTotal - alreadyBooked));
          }
          return tx.booking.create({ data: bookingData });
        }, { maxWait: TX_MAX_WAIT_MS, timeout: TX_TIMEOUT_MS });
      } catch (err) {
        if (err instanceof SoldOutError) {
          return NextResponse.json(
            { error: `Sold out: only ${err.left} "${roomTypeLabel}" room(s) left for these dates.` },
            { status: 409 }
          );
        }
        throw err;
      }
    } else {
      booking = await prisma.booking.create({ data: bookingData });
    }

    return NextResponse.json(
      { ...booking, piAmount, nights, nightlyPrice, roomType: roomTypeLabel },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.issues[0].message, field: error.issues[0].path.join('.') },
        { status: 400 }
      );
    }
    if (error instanceof Error && error.message === 'UNKNOWN_ROOM_TYPE') {
      return NextResponse.json({ error: 'Unknown room type' }, { status: 400 });
    }
    if (error instanceof Error && error.message.startsWith('PI_PER_')) {
      logger.error('Create booking error: missing conversion rate:', error.message);
      captureException(error, { context: 'bookings POST - missing PI_PER_ rate' });
      return NextResponse.json(
        { error: 'Bookings in this currency are temporarily unavailable. Please try again later.' },
        { status: 503 }
      );
    }
    // Two transactions can race for the last room. The loser's transaction is
    // aborted by Postgres or times out, and that is a "try again", not a server
    // error: a 500 tells the person the app is broken when the room was simply
    // taken. P2024 is the pool never giving us a connection at all, which is a
    // moment's wait, not a broken booking (DATA-6).
    const prismaCode = (error as { code?: unknown } | null)?.code;
    if (prismaCode === 'P2028' || prismaCode === 'P2034') {
      return NextResponse.json(
        { error: 'That room was taken while you were booking. Try again.' },
        { status: 409 }
      );
    }
    if (prismaCode === 'P2024') {
      return NextResponse.json(
        { error: 'The booking service is busy. Please try again in a moment.' },
        { status: 503, headers: { 'Retry-After': '2' } }
      );
    }
    console.error('Create booking error:', safeError(error));
    return NextResponse.json({ error: 'Failed to create booking' }, { status: 500 });
  }
}

/* ===============================
   PATCH – User can only cancel
================================ */

export async function PATCH(request: NextRequest) {
  try {
    const guard = await requireUser();
    if ('response' in guard) {return guard.response;}
    const { userId } = guard;
    const limited = await checkRateLimit(request, 'payment', `bookings-patch:${userId}`);
    if (limited) {return limited;}

    const { bookingId, reason } = cancelSchema.parse(await request.json().catch(() => null));

    const booking = await prisma.booking.findUnique({ where: { id: bookingId } });
    if (!booking || booking.userId !== userId) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    // Case 1: still pending and unpaid - but Pi may still hold a payment open
    // for it, and Pi allows one open payment per user, so cancelling only our
    // side leaves the person unable to pay for anything else. Ask Pi first.
    // A transaction on that payment, an unreachable Pi, or a refused cancel are
    // all refusals: nothing changes and the person is told (A6).
    const caseOne = booking.status === 'pending' && booking.paymentStatus === 'unpaid';
    const openOnPi = caseOne
      ? await prisma.payment.findFirst({
          where: { bookingId, status: 'pending', piPaymentId: { not: null } },
          select: { id: true, piPaymentId: true },
        })
      : null;
    if (openOnPi?.piPaymentId) {
      let onPi: Awaited<ReturnType<typeof getPayment>>;
      try {
        onPi = await getPayment(openOnPi.piPaymentId);
      } catch (err) {
        logger.warn('[bookings PATCH] could not reach Pi to check the open payment:', err instanceof Error ? err.message : err);
        return NextResponse.json(
          { error: 'We could not reach Pi to close the payment. Nothing was cancelled - try again shortly.' },
          { status: 409 }
        );
      }
      if (onPi.transaction?.txid || onPi.status?.transaction_verified) {
        return NextResponse.json(
          {
            error:
              'A payment for this booking may have gone through, so it cannot be cancelled here. Contact support.',
          },
          { status: 409 }
        );
      }
      try {
        await cancelPayment(openOnPi.piPaymentId);
      } catch (err) {
        logger.warn('[bookings PATCH] Pi refused the cancel:', err instanceof Error ? err.message : err);
        return NextResponse.json(
          { error: 'Pi did not confirm the cancel. Nothing was cancelled - try again shortly.' },
          { status: 409 }
        );
      }
    }

    // Case 1: still pending and unpaid — cancel outright, no money ever moved.
    const cancelled = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      const res = await tx.booking.updateMany({
        where: { id: bookingId, userId, status: 'pending', paymentStatus: 'unpaid' },
        data: { status: 'cancelled' },
      });
      if (res.count === 0) {return null;}

      const openPayments = await tx.payment.findMany({
        where: { bookingId, status: 'pending' },
        select: { id: true },
      });
      for (const p of openPayments) {
        await transitionPayment(tx, {
          paymentId: p.id,
          from: ['pending'],
          to: 'cancelled',
          actor: `user:${userId}`,
          reason: 'Booking cancelled by the user before payment',
        });
      }
      return tx.booking.findUnique({ where: { id: bookingId } });
    }, { maxWait: TX_MAX_WAIT_MS, timeout: TX_TIMEOUT_MS });

    if (cancelled) {
      return NextResponse.json(cancelled);
    }

    // Case 2: already paid. This app has no automated Pi refund (App-to-User
    // payment) wired up yet — that requires the app's own funded Pi wallet
    // and its private seed, which is a credential/decision only the site
    // owner can provide, so real money is never moved here automatically.
    // Instead of a dead-end error, this marks the booking as a tracked
    // refund request and emails ADMIN_EMAIL (if configured) with everything
    // needed to send the refund manually from the Pi Wallet app.
    //
    // Only for bookings that haven't started yet, and only once.
    //
    // What "haven't started" means here, and its known consequence: startDate
    // is the UTC midnight of the check-in date, so `startDate > now` is false for
    // the whole of the check-in day. A booking that checks in today therefore
    // cannot be refunded at all, not even minutes after paying, and the guard
    // closes at 00:00Z, hours before a same-day check-in. Widening it (to the
    // check-in hour, or to the whole check-in day) is a refund-policy decision,
    // so it is recorded here and deliberately left unchanged.
    //
    // The 2% Pi cashback credited when the payment completed is reversed in
    // the SAME transaction (capped at the user's current balance), so a user
    // can't pay, collect cashback, and then be refunded in full.
    const refundRequested = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
      const res = await tx.booking.updateMany({
        where: {
          id: bookingId,
          userId,
          status: 'confirmed',
          paymentStatus: 'paid',
          startDate: { gt: new Date() },
        },
        data: { status: 'refund_requested' },
      });
      if (res.count === 0) {return false;}

      const completed = await tx.payment.findFirst({
        where: { bookingId, status: 'completed' },
        orderBy: { createdAt: 'desc' },
        select: { id: true, userId: true, metadata: true },
      });
      if (completed) {
        // Refund workflow: record WHEN and WHY it was requested (once). The
        // payment stays 'completed' until the refund is actually sent.
        const flagged = await tx.payment.updateMany({
          where: { id: completed.id, status: 'completed', refundRequestedAt: null },
          data: { refundRequestedAt: new Date(), refundReason: reason ?? null },
        });
        if (flagged?.count !== 0) {
          await tx.paymentEvent.create({
            data: {
              paymentId: completed.id,
              fromStatus: 'completed',
              toStatus: 'completed',
              actor: `user:${userId}`,
              reason: `Refund requested${reason ? `: ${reason}` : ''}`,
            },
          });
        }
      }
      // The cashback is not taken here. A request can be refused or never
      // processed, and the credit would be gone anyway; it is reversed when the
      // refund is actually recorded, in markRefunded (PAY-15).
      return true;
    }, { maxWait: TX_MAX_WAIT_MS, timeout: TX_TIMEOUT_MS });

    // Case 3: still pending, but Pi approved the payment and it is processing.
    // The sweep would release this booking within the hour, and until then the
    // person was told they could not cancel it at all. They can now, but only
    // after Pi is asked: a payment that already carries a transaction is money
    // that moved, and an unreachable Pi is not "nothing happened", so both are
    // refusals and neither cancels anything (PAY-5).
    if (booking.status === 'pending' && booking.paymentStatus === 'processing') {
      const payment = await prisma.payment.findFirst({
        where: { bookingId, status: { in: ['pending', 'approved'] } },
        orderBy: { createdAt: 'desc' },
        select: { id: true, piPaymentId: true },
      });

      // Nothing about Pi's state is known without the payment row, and a cancel
      // that guesses is a cancel that leaves a payment open on Pi - which blocks
      // the traveller's next attempt. Refuse instead.
      if (!payment?.piPaymentId) {
        logger.warn('[bookings PATCH] cancel refused: no open payment row for booking', bookingId);
        return NextResponse.json(
          {
            error:
              'We could not find the open payment for this booking, so nothing was cancelled. Contact support.',
          },
          { status: 409 }
        );
      }

      {
        let piPayment: Awaited<ReturnType<typeof getPayment>>;
        try {
          piPayment = await getPayment(payment.piPaymentId);
        } catch (err) {
          logger.warn('[bookings PATCH] cancel refused: Pi could not be asked', safeError(err));
          return NextResponse.json(
            {
              error:
                'We could not confirm with Pi that nothing has moved, so nothing was cancelled. Try again in a moment.',
            },
            { status: 409 }
          );
        }
        const carriesTransaction =
          Boolean(piPayment.transaction?.txid) ||
          piPayment.transaction?.verified === true ||
          Boolean(piPayment.status?.transaction_verified);
        if (carriesTransaction) {
          return NextResponse.json(
            {
              error:
                'This payment already carries a transaction, so it cannot be cancelled here. Contact support.',
            },
            { status: 409 }
          );
        }

        // Close it on Pi BEFORE our own rows move. Leaving it open there is what
        // blocked the traveller's next payment: Pi allows one open payment per
        // user. A failed cancel is a refusal, never a silent half-cancel.
        try {
          await cancelPayment(payment.piPaymentId);
        } catch (err) {
          logger.warn('[bookings PATCH] cancel refused: Pi refused the cancel', safeError(err));
          return NextResponse.json(
            {
              error:
                'Pi did not confirm the cancellation, so nothing was cancelled. Try again in a moment.',
            },
            { status: 409 }
          );
        }
      }

      const released = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
        if (payment) {
          const moved = await transitionPayment(tx, {
            paymentId: payment.id,
            from: ['pending', 'approved'],
            to: 'cancelled',
            actor: `user:${userId}`,
            reason: 'Booking cancelled by the user while the payment was processing',
          });
          if (!moved) {return false;}
        }
        const res = await tx.booking.updateMany({
          where: { id: bookingId, userId, status: 'pending', paymentStatus: 'processing' },
          data: { status: 'cancelled', paymentStatus: 'failed' },
        });
        return res.count > 0;
      }, { maxWait: TX_MAX_WAIT_MS, timeout: TX_TIMEOUT_MS });

      if (!released) {
        return NextResponse.json(
          { error: 'This booking can no longer be cancelled or refunded.' },
          { status: 409 }
        );
      }
      return NextResponse.json({ status: 'cancelled' });
    }

    if (!refundRequested) {
      return NextResponse.json(
        { error: 'This booking can no longer be cancelled or refunded.' },
        { status: 400 }
      );
    }

    const [withUser, payment] = await Promise.all([
      prisma.booking.findUnique({ where: { id: bookingId }, include: { user: true } }),
      prisma.payment.findFirst({ where: { bookingId, status: 'completed', currency: 'PI' }, orderBy: { createdAt: 'desc' } }),
    ]);

    const adminEmail = process.env.ADMIN_EMAIL;
    if (adminEmail && withUser) {
      runAfterResponse('bookings PATCH refund email', () =>
        sendRefundRequestEmail(adminEmail, {
          bookingId: withUser.id,
          bookingCode: withUser.bookingCode,
          itemName: withUser.itemName,
          userEmail: withUser.user.email,
          userName: withUser.user.name || withUser.user.email,
          userPiWalletId: withUser.user.piWalletId,
          amount: payment?.amount ?? 0,
          currency: 'PI',
          piTxid: payment?.piTxid,
        })
      );
    } else if (!adminEmail) {
      logger.warn('[bookings PATCH] ADMIN_EMAIL not configured — refund request for booking', bookingId, 'was not emailed to anyone.');
      // Nobody was emailed, so the request is recorded where an admin can find
      // it instead of living only in a log line (PAY-17).
      try {
        await prisma.auditLog.create({
          data: {
            action: 'refund_request_no_admin_email',
            entityType: 'payment',
            entityId: payment?.id ?? bookingId,
            changes: JSON.stringify({ bookingId }),
          },
        });
      } catch (err) {
        logger.warn('[bookings PATCH] could not record the refund request without ADMIN_EMAIL:', safeError(err));
      }
    }

    return NextResponse.json({
      id: bookingId,
      status: 'refund_requested',
      message: 'Refund requested. This is processed manually and may take a few days.',
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0].message }, { status: 400 });
    }
    logger.error('Cancel/refund booking error:', safeError(error));
    captureException(error instanceof Error ? error : new Error(String(error)), { context: 'bookings PATCH' });
    return NextResponse.json({ error: 'Failed to cancel booking' }, { status: 500 });
  }
}
