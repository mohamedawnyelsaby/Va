import { it, expect } from 'vitest';
import { apply, payout, fees, UNITS_PER_PI as U, type Booking } from './booking-flow';
const H = 3_600_000;
const b: Booking = { state: 'FUNDED', price: 100 * U, fundedAt: 0, arrivalAt: 100 * H };
it('enforces the escrow booking rules', () => {
  const c = apply(b, { type: 'HOTEL_CONFIRM' }, H);
  expect(payout(c)).toBeNull();
  expect(payout(apply(c, { type: 'GUEST_ARRIVED' }, 100 * H))).toEqual({ guest: 0, hotel: 98 * U, app: 4 * U });
  expect(payout(apply(c, { type: 'HOTEL_CANCEL' }, H))).toEqual({ guest: 102 * U, hotel: 0, app: 0 });
  expect(() => apply(c, { type: 'GUEST_CANCEL' }, 60 * H)).toThrow();
  expect(() => apply(c, { type: 'TIMEOUT' }, 110 * H)).toThrow();
  expect(apply(c, { type: 'TIMEOUT' }, 124 * H).state).toBe('RELEASED');
  expect(apply(b, { type: 'TIMEOUT' }, 24 * H).state).toBe('REFUNDED');
  const d = apply(c, { type: 'GUEST_DISPUTE' }, 101 * H);
  expect(() => apply(d, { type: 'TIMEOUT' }, 999 * H)).toThrow();
  const p = payout(apply({ ...b, price: 333 }, { type: 'HOTEL_REJECT' }, 1))!;
  expect(p.guest).toBe(fees(333).guestPays);
});
