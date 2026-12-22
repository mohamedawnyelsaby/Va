// PATH: src/lib/escrow/booking-flow.ts
//
// The rules of an escrowed hotel booking, with no money and no I/O. Nothing
// imports this yet. The app, and later the contract, must follow these rules.
//
// Amounts are integers in Pi's smallest unit (1 Pi = 10,000,000 units), so no
// split can lose or create money through floating point.

export const UNITS_PER_PI = 10_000_000;
const HOUR = 3_600_000;

export const RULES = {
  guestFeePercent: 2,
  hotelFeePercent: 2,
  hotelConfirmWindow: 24 * HOUR,
  freeCancelBeforeArrival: 48 * HOUR,
  disputeWindowAfterArrival: 24 * HOUR,
} as const;

export type State =
  | 'FUNDED' // guest paid into escrow, waiting for the hotel
  | 'CONFIRMED' // hotel accepted the booking
  | 'DISPUTED' // funds frozen until the arbiter decides
  | 'RELEASED' // hotel and app paid
  | 'REFUNDED'; // guest got everything back

export interface Booking {
  state: State;
  price: number; // room price in units, without the guest fee
  fundedAt: number; // ms since epoch
  arrivalAt: number; // ms since epoch, check-in time
}

export type Action =
  | { type: 'HOTEL_CONFIRM' }
  | { type: 'HOTEL_REJECT' }
  | { type: 'HOTEL_CANCEL' }
  | { type: 'GUEST_CANCEL' }
  | { type: 'GUEST_ARRIVED' }
  | { type: 'GUEST_DISPUTE' }
  | { type: 'TIMEOUT' }
  | { type: 'ARBITER_RELEASE' }
  | { type: 'ARBITER_REFUND' };

export interface Payout {
  guest: number;
  hotel: number;
  app: number;
}

export function fees(price: number) {
  if (!Number.isSafeInteger(price) || price <= 0) {
    throw new Error('INVALID_PRICE');
  }
  const guestFee = Math.floor((price * RULES.guestFeePercent) / 100);
  const hotelFee = Math.floor((price * RULES.hotelFeePercent) / 100);
  return { guestFee, hotelFee, guestPays: price + guestFee };
}

/** Where the locked money goes. Null while it is still locked. */
export function payout(booking: Booking): Payout | null {
  const { guestFee, hotelFee, guestPays } = fees(booking.price);
  if (booking.state === 'RELEASED') {
    return { guest: 0, hotel: booking.price - hotelFee, app: guestFee + hotelFee };
  }
  if (booking.state === 'REFUNDED') {
    return { guest: guestPays, hotel: 0, app: 0 };
  }
  return null;
}

/**
 * Returns the next state, or throws if the action is not allowed. The caller
 * must check WHO sent the action before calling this.
 */
export function apply(booking: Booking, action: Action, now: number): Booking {
  const to = (state: State): Booking => ({ ...booking, state });
  const { state, fundedAt, arrivalAt } = booking;
  const confirmBy = Math.min(fundedAt + RULES.hotelConfirmWindow, arrivalAt);
  const disputeBy = arrivalAt + RULES.disputeWindowAfterArrival;

  if (state === 'FUNDED') {
    if (action.type === 'HOTEL_CONFIRM' && now < confirmBy) {return to('CONFIRMED');}
    if (action.type === 'HOTEL_REJECT') {return to('REFUNDED');}
    // Nothing is promised yet, so the guest can always back out.
    if (action.type === 'GUEST_CANCEL') {return to('REFUNDED');}
    if (action.type === 'TIMEOUT' && now >= confirmBy) {return to('REFUNDED');}
  }

  if (state === 'CONFIRMED') {
    if (action.type === 'HOTEL_CANCEL') {return to('REFUNDED');}
    if (action.type === 'GUEST_CANCEL' && now <= arrivalAt - RULES.freeCancelBeforeArrival) {
      return to('REFUNDED');
    }
    if (action.type === 'GUEST_ARRIVED' && now >= arrivalAt) {return to('RELEASED');}
    if (action.type === 'GUEST_DISPUTE' && now < disputeBy) {return to('DISPUTED');}
    // Silence after the dispute window counts as arrival (or a no-show).
    if (action.type === 'TIMEOUT' && now >= disputeBy) {return to('RELEASED');}
  }

  if (state === 'DISPUTED') {
    if (action.type === 'ARBITER_RELEASE') {return to('RELEASED');}
    if (action.type === 'ARBITER_REFUND') {return to('REFUNDED');}
  }

  throw new Error(`NOT_ALLOWED: ${action.type} in ${state}`);
}
