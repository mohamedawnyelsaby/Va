// src/lib/pricing.ts
// Single source of truth for prices. The server computes every amount; the
// client only displays what the server returns. Nothing here trusts client
// input.

import { logger } from '@/lib/logger';

export const TAX_RATE = 0.1; // 10% — same value the booking page used to display
// Cashback is switched off: it was only a number in our own database (no Pi was ever sent to
// the user's wallet), so it is not offered. Keep at 0 until rewards can really be paid out.
export const CASHBACK_RATE = 0;

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/** Pi supports up to 7 decimal places. */
export function roundPi(n: number): number {
  return Math.round((n + Number.EPSILON) * 1e7) / 1e7;
}

export function countNights(start: Date, end: Date): number {
  const nights = Math.ceil((end.getTime() - start.getTime()) / 86_400_000);
  return Math.max(1, nights);
}

export interface RoomType {
  type: string;
  price: number;
  /**
   * Optional total inventory for this room type. When a hotel's roomTypes
   * JSON doesn't declare this (the case for every hotel today, since this
   * field didn't exist before), availability is never enforced — current
   * behaviour is preserved exactly. Set it on a room type to turn on real
   * overbooking protection for that room type.
   */
  totalRooms?: number;
}

/**
 * Resolves the nightly price for a hotel.
 * - roomType given and found  -> that room's price
 * - roomType given, not found -> throws (tampered / stale request),
 *   except the default placeholder 'Standard' which maps to the first room
 * - no roomType / no rooms    -> hotel.pricePerNight
 */
export function resolveNightlyPrice(
  hotel: { pricePerNight: number; roomTypes: unknown[] },
  roomType?: string
): { roomType: string; price: number; totalRooms?: number } {
  const rooms = (hotel.roomTypes ?? []).filter(
    (r): r is RoomType =>
      typeof r === 'object' &&
      r !== null &&
      typeof (r as RoomType).type === 'string' &&
      typeof (r as RoomType).price === 'number' &&
      (r as RoomType).price > 0
  );

  const withTotal = (r: RoomType) => ({
    roomType: r.type,
    price: r.price,
    totalRooms: typeof r.totalRooms === 'number' && r.totalRooms > 0 ? r.totalRooms : undefined,
  });

  if (roomType && rooms.length > 0) {
    const match = rooms.find((r) => r.type === roomType);
    if (match) {return withTotal(match);}
    // The booking page sends the placeholder 'Standard' when the user did not
    // pick a room; that means "the first listed room" (previous behaviour).
    if (roomType === 'Standard') {return withTotal(rooms[0]);}
    throw new Error('UNKNOWN_ROOM_TYPE');
  }
  return { roomType: roomType || 'Standard', price: hotel.pricePerNight };
}

export function computeHotelTotal(params: {
  nightlyPrice: number;
  nights: number;
  rooms: number;
}): number {
  const subtotal = params.nightlyPrice * params.nights * params.rooms;
  return round2(subtotal * (1 + TAX_RATE));
}

/**
 * A fully priced hotel stay: the amount charged plus the lines that add up to it.
 * `total` is computeHotelTotal()'s result, unchanged and never re-derived here.
 */
export interface HotelQuote {
  /** The room the price was resolved for (an unknown type throws, it never guesses). */
  roomType: string;
  nightlyPrice: number;
  nights: number;
  rooms: number;
  /** nightlyPrice x nights x rooms, to the cent. Display line only. */
  subtotal: number;
  /** What the service fee adds, to the cent: total - subtotal. Display line only. */
  tax: number;
  /** THE amount charged for this stay. */
  total: number;
  /** Declared inventory for the room type, when the catalogue declares one. */
  totalRooms?: number;
}

/**
 * Prices one stay, once. The hotel page renders what this returns and
 * /api/bookings charges what this returns, so the number a visitor reads and
 * the number taken for the same booking cannot drift apart: they are the same
 * call, on the same catalogue row, with the same room resolution.
 *
 * The room price comes from the hotel row (resolveNightlyPrice), never from a
 * price the caller supplies, so a tampered or stale client can't move the
 * number either way.
 */
export function computeHotelQuote(params: {
  hotel: { pricePerNight: number; roomTypes: unknown[] };
  roomType?: string;
  nights: number;
  rooms: number;
}): HotelQuote {
  const room = resolveNightlyPrice(params.hotel, params.roomType);
  const total = computeHotelTotal({
    nightlyPrice: room.price,
    nights: params.nights,
    rooms: params.rooms,
  });
  const subtotal = round2(room.price * params.nights * params.rooms);
  return {
    roomType: room.roomType,
    nightlyPrice: room.price,
    nights: params.nights,
    rooms: params.rooms,
    subtotal,
    tax: round2(total - subtotal),
    total,
    totalRooms: room.totalRooms,
  };
}

const warnedRates = new Set<string>();

/**
 * Converts a fiat amount to Pi.
 * Rate comes from env `PI_PER_<CURRENCY>` = how many Pi equal 1 unit of that
 * currency (e.g. PI_PER_USD=3.1416).
 *
 * SECURITY: a missing/invalid rate used to silently fall back to 1:1, which
 * would charge or credit the wrong amount of real Pi for a JPY or EUR
 * booking. In production this now throws instead — better to fail the
 * request than move real money at the wrong rate. In development, 1:1 is
 * used so local work doesn't require every rate to be configured, with a
 * one-time warning per currency.
 */
export function toPiAmount(amount: number, currency: string): number {
  const cur = (currency || 'USD').toUpperCase();
  if (cur === 'PI') {return roundPi(amount);}

  const raw = process.env[`PI_PER_${cur}`];
  const rate = raw ? Number(raw) : NaN;

  if (Number.isFinite(rate) && rate > 0) {
    return roundPi(amount * rate);
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      `PI_PER_${cur} is not configured. Refusing to charge/credit Pi using an ` +
        'unconfigured conversion rate.'
    );
  }

  if (!warnedRates.has(cur)) {
    warnedRates.add(cur);
    logger.warn(
      `[pricing] PI_PER_${cur} is not set — using 1 ${cur} = 1 Pi for local development. ` +
        'Set PI_PER_<CURRENCY> in the environment before deploying.'
    );
  }
  return roundPi(amount);
}
