// src/lib/bookings/hold.ts
//
// How long an unpaid booking keeps its rooms, and the check that the rooms it
// claims are still there. Both live here so the booking path that takes a hold
// and the payment path that charges for it cannot drift apart (DATA-1).
import type { Prisma } from '@prisma/client';

export const PENDING_HOLD_MS = 60 * 60 * 1000;

/** The bit of a transaction client this check needs, so it works on prisma or on a tx. */
type AggregateClient = Pick<Prisma.TransactionClient, 'booking'>;

export type HoldQuery = {
  hotelId: string;
  roomType: string;
  /** The booking being checked; its own rooms must not count against it. */
  bookingId: string;
  rooms: number;
  startDate: Date;
  endDate: Date;
  /** Rooms the hotel has of this type. Unknown inventory is one room, never infinite. */
  totalRooms: number;
};

/**
 * Whether this booking's rooms still fit in the hotel, counting only bookings
 * that are actually holding rooms: confirmed ones, ones already being paid for,
 * and unpaid ones inside the hold window. Must be called inside the advisory
 * lock, or two payments can both see the last room as free.
 */
export async function roomStillAvailable(tx: AggregateClient, q: HoldQuery): Promise<boolean> {
  const overlapping = await tx.booking.aggregate({
    where: {
      hotelId: q.hotelId,
      roomType: q.roomType,
      id: { not: q.bookingId },
      startDate: { lt: q.endDate },
      endDate: { gt: q.startDate },
      OR: [
        { status: { in: ['confirmed', 'refund_requested'] } },
        { status: 'pending', paymentStatus: 'processing' },
        { status: 'pending', createdAt: { gt: new Date(Date.now() - PENDING_HOLD_MS) } },
      ],
    },
    _sum: { rooms: true },
  });
  return (overlapping._sum.rooms ?? 0) + q.rooms <= q.totalRooms;
}
