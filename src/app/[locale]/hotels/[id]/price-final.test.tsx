// src/app/[locale]/hotels/[id]/price-final.test.tsx
//
// Regression test for the double-priced total.
//
// The hotel page used to price the stay itself (`subtotal * 1.1`) while
// /api/bookings charged computeHotelTotal(). Two calculations of one number
// meant the number shown could differ from the number taken.
//
// This test renders the real page, drives the real POST /api/bookings handler
// for the same stay, and asserts that the number on the page IS the number the
// payment path charges: the stored totalPrice, converted by toPiAmount() the
// way /api/payments/pi/create converts it — and, because π is only shown to two
// decimals, that the figure displayed is never SMALLER than the charge.
//
// (Driven with react-dom/client directly: @testing-library/dom is not a
// dependency of this project.)
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import type { NextRequest } from 'next/server';
import { computeHotelQuote, toPiAmount } from '@/lib/pricing';

const HOTEL = {
  id: 'h1',
  name: 'Nile Grand',
  description: 'A hotel on the river.',
  city: 'Cairo',
  country: 'Egypt',
  currency: 'USD',
  pricePerNight: 100,
  amenities: [],
  images: [],
  thumbnail: null,
  rating: 4.5,
  reviewCount: 12,
  starRating: 5,
  // The room list is the only place a bookable price comes from.
  roomTypes: [
    { type: 'Deluxe', price: 100, guests: 2, totalRooms: 10 },
    { type: 'Suite', price: 250, guests: 3, totalRooms: 10 },
  ],
  // A real listing: it names its supplier and that supplier's reference.
  supplier: 'Test Supplier',
  externalRef: 'TS-1',
};

/** A hotel whose single room type is priced at `price` (so it is pre-selected). */
const hotelAt = (price: number, name = 'Priced Hotel') => ({
  ...HOTEL,
  id: 'h1',
  name,
  pricePerNight: price,
  roomTypes: [{ type: 'Standard', price, guests: 2, totalRooms: 20 }],
});

const m = vi.hoisted(() => ({
  hotelFindUnique: vi.fn(),
  bookingFindFirst: vi.fn(),
  bookingCreate: vi.fn(),
  bookingCount: vi.fn(),
  tx: {
    $executeRaw: vi.fn(),
    booking: { updateMany: vi.fn(), aggregate: vi.fn(), create: vi.fn() },
  },
}));

vi.mock('next/navigation', () => ({
  useParams: () => ({ locale: 'en', id: 'h1' }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => '/en/hotels/h1',
}));

vi.mock('next-auth/react', () => ({
  useSession: () => ({ status: 'unauthenticated', data: null }),
  SessionProvider: ({ children }: { children: React.ReactNode }) => children,
}));

vi.mock('@/lib/auth/guards', () => ({
  requireUser: vi.fn().mockResolvedValue({ userId: 'u1' }),
}));
vi.mock('@/lib/rate-limit', () => ({ checkRateLimit: vi.fn().mockResolvedValue(null) }));
vi.mock('@/lib/monitoring/sentry', () => ({ captureException: vi.fn() }));
vi.mock('@/lib/email/notifications', () => ({ sendRefundRequestEmail: vi.fn() }));
vi.mock('@/lib/db', () => ({
  TX_MAX_WAIT_MS: 10_000, TX_TIMEOUT_MS: 15_000, prisma: {
    $transaction: (fn: (t: typeof m.tx) => unknown) => fn(m.tx),
    booking: {
      findUnique: vi.fn(),
      findFirst: m.bookingFindFirst,
      create: m.bookingCreate,
      count: m.bookingCount,
    },
    hotel: { findUnique: m.hotelFindUnique },
    payment: { findFirst: vi.fn() },
  },
}));

import HotelDetailPage from '@/app/[locale]/hotels/[id]/page';
import { POST } from '@/app/api/bookings/route';

/* ---------------- helpers ---------------- */

const isoDay = (offsetDays: number) => {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

const CHECK_IN = isoDay(20);
const CHECK_OUT = isoDay(22);
const NIGHTS = 2;
const ROOMS = 2;

/** What the payment path charges for this stay: POST /api/bookings stores
 *  booking.totalPrice, and /api/payments/pi/create charges
 *  toPiAmount(booking.totalPrice, booking.currency). */
async function chargeFor(
  roomType: string,
  rooms = ROOMS,
  hotel: typeof HOTEL = HOTEL,
  checkIn = CHECK_IN,
  checkOut = CHECK_OUT
) {
  m.hotelFindUnique.mockResolvedValue(hotel);
  m.bookingCount.mockResolvedValue(0);
  m.bookingFindFirst.mockResolvedValue(null);
  m.tx.$executeRaw.mockResolvedValue(undefined);
  m.tx.booking.aggregate.mockResolvedValue({ _sum: { rooms: 0 } });
  m.tx.booking.create.mockImplementation(async ({ data }: { data: object }) => ({ id: 'b1', ...data }));

  const res = await POST(
    new Request('http://localhost/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        type: 'hotel',
        itemId: 'h1',
        startDate: new Date(checkIn).toISOString(),
        endDate: new Date(checkOut).toISOString(),
        checkInDate: new Date(checkIn).toISOString(),
        checkOutDate: new Date(checkOut).toISOString(),
        guests: 2,
        rooms,
        roomType,
      }),
    }) as unknown as NextRequest
  );
  expect(res.status).toBe(201);
  const body = await res.json();
  return {
    totalPrice: body.totalPrice as number,
    piAmount: body.piAmount as number,
    nights: body.nights as number,
  };
}

const jsonResponse = (data: unknown) => ({ ok: true, status: 200, json: async () => data });

// The hotel the page's GET /api/hotels/h1 returns (swapped per test).
let servedHotel: typeof HOTEL = HOTEL;

function mockFetch() {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string | URL) => {
      const u = String(url);
      if (u.includes('/api/hotels/')) {return jsonResponse(servedHotel);}
      if (u.includes('/api/reviews')) {return jsonResponse({ reviews: [], total: 0 });}
      if (u.includes('/api/favorites')) {return jsonResponse({ isFavorited: false });}
      return jsonResponse({});
    })
  );
}

let root: Root | null = null;
let container: HTMLDivElement | null = null;

const openPage = async (search: string) => {
  window.history.replaceState({}, '', `/en/hotels/h1${search ? `?${search}` : ''}`);
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root?.render(<HotelDetailPage />);
  });
  return container;
};

const closePage = () => {
  act(() => root?.unmount());
  root = null;
  container?.remove();
  container = null;
};

/** Waits (through React's async effects) until the selector appears. */
async function waitForEl(selector: string, timeoutMs = 3000): Promise<HTMLElement> {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const el = container?.querySelector(selector) as HTMLElement | null;
    if (el) {return el;}
    await act(async () => {
      await new Promise((r) => setTimeout(r, 25));
    });
  }
  throw new Error(`timed out waiting for ${selector}`);
}

/** "π 1,382.31" -> 1382.31 */
const parsePi = (text: string | null | undefined) => Number((text ?? '').replace(/[^0-9.]/g, ''));

const staySearch = `checkIn=${CHECK_IN}&checkOut=${CHECK_OUT}&guests=2&rooms=${ROOMS}`;

/* ---------------- tests ---------------- */

beforeEach(() => {
  vi.clearAllMocks();
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  // A non-1:1 rate, so a wrong amount can't hide behind "1 USD = 1 Pi".
  servedHotel = HOTEL;
  process.env.PI_PER_USD = '3.1416';
  process.env.NEXT_PUBLIC_PI_RATES = JSON.stringify({ USD: 3.1416 });
  mockFetch();
});

afterEach(() => {
  closePage();
  vi.unstubAllGlobals();
  delete process.env.PI_PER_USD;
  delete process.env.NEXT_PUBLIC_PI_RATES;
});

describe('the hotel page shows the amount the payment path charges', () => {
  it('renders the server-priced total for the selected room', async () => {
    const charged = await chargeFor('Deluxe');
    await openPage(staySearch);

    const shown = await waitForEl('[data-testid="booking-total"]');

    // 1. The number on the page is the stored total, priced by the same module
    //    the booking request uses (and the same room resolution).
    expect(charged.nights).toBe(NIGHTS);
    expect(charged.totalPrice).toBe(
      computeHotelQuote({ hotel: HOTEL, roomType: 'Deluxe', nights: NIGHTS, rooms: ROOMS }).total
    );
    // 2. ...converted to Pi exactly as /api/payments/pi/create converts it.
    expect(charged.piAmount).toBe(toPiAmount(charged.totalPrice, 'USD'));
    // 3. ...and shown to two decimals rounded UP, so it is never below the charge.
    //    (100 x 2 nights x 2 rooms) + 10% = 440 USD = 1,382.304 Pi -> "π 1,382.31"
    expect(charged.piAmount).toBeCloseTo(1382.304, 6);
    expect(shown.textContent).toBe('π 1,382.31');
    expect(parsePi(shown.textContent)).toBeGreaterThanOrEqual(charged.piAmount);
  });

  it('says the total is the final amount, in so many words', async () => {
    await openPage(staySearch);
    const note = await waitForEl('[data-testid="booking-total-note"]');
    const text = (note.textContent ?? '').toLowerCase();
    expect(text).toContain('final amount');
    expect(text).toContain('exactly what you pay');
  });

  it('follows the selected room type, and still matches what the server charges', async () => {
    const suite = await chargeFor('Suite');
    await openPage(staySearch);
    await waitForEl('[data-testid="booking-total"]');

    const suiteRadio = Array.from(container?.querySelectorAll('[role="radio"]') ?? []).find((el) =>
      (el.textContent ?? '').includes('Suite')
    ) as HTMLElement;
    expect(suiteRadio).toBeTruthy();
    await act(async () => {
      suiteRadio.click();
    });

    const shown = await waitForEl('[data-testid="booking-total"]');
    // (250 x 2 nights x 2 rooms) + 10% = 1100 USD = 3,455.76 Pi (exactly two decimals)
    expect(shown.textContent).toBe('π 3,455.76');
    expect(parsePi(shown.textContent)).toBeGreaterThanOrEqual(suite.piAmount);
    expect(suite.totalPrice).toBe(1100);
  });

  it('shows the charged amount, not its own rounding (the old `subtotal * 1.1` case)', async () => {
    // 10.05 x 1 night x 1 room = 10.05; the charged total is round2(11.055) = 11.06.
    // The page used to multiply by 1.1 itself and show 11.055 -> π 34.73, while
    // the payment path charged 11.06 -> π 34.75. Two cents of the user's money,
    // visible on screen.
    const HALF_CENT = hotelAt(10.05);
    servedHotel = HALF_CENT;
    const charged = await chargeFor('Standard', 1, HALF_CENT, CHECK_IN, isoDay(21));
    await openPage(`checkIn=${CHECK_IN}&checkOut=${isoDay(21)}&guests=1&rooms=1`);

    const shown = await waitForEl('[data-testid="booking-total"]');
    expect(charged.totalPrice).toBe(11.06);
    expect(shown.textContent).toBe('π 34.75');
    expect(parsePi(shown.textContent)).toBeGreaterThanOrEqual(charged.piAmount);
    // The old, locally computed number must never appear.
    expect(shown.textContent).not.toBe('π 34.73');
  });

  it('never displays a total smaller than the charge, and its lines add up to it', async () => {
    const cases = [
      { label: '100/night, 2 nights, 2 rooms', hotel: HOTEL, roomType: 'Deluxe', rooms: 2, nights: 2 },
      { label: '250/night, 2 nights, 2 rooms', hotel: hotelAt(250), roomType: 'Standard', rooms: 2, nights: 2 },
      { label: '10.05/night, 1 night, 1 room (half cent)', hotel: hotelAt(10.05), roomType: 'Standard', rooms: 1, nights: 1 },
      { label: '33.33/night, 3 nights, 1 room', hotel: hotelAt(33.33), roomType: 'Standard', rooms: 1, nights: 3 },
      { label: '187.50/night, 7 nights, 2 rooms (lands on exactly 2 decimals)', hotel: hotelAt(187.5), roomType: 'Standard', rooms: 2, nights: 7 },
    ];

    for (const c of cases) {
      servedHotel = c.hotel;
      const checkOut = isoDay(20 + c.nights);
      const charged = await chargeFor(c.roomType, c.rooms, c.hotel, CHECK_IN, checkOut);

      await openPage(`checkIn=${CHECK_IN}&checkOut=${checkOut}&guests=2&rooms=${c.rooms}`);
      const shown = await waitForEl('[data-testid="booking-total"]');
      const subtotal = await waitForEl('[data-testid="booking-subtotal"]');
      const fee = await waitForEl('[data-testid="booking-fee"]');

      const shownPi = parsePi(shown.textContent);
      // Never below the amount taken...
      expect(shownPi, c.label).toBeGreaterThanOrEqual(charged.piAmount);
      // ...and never more than a cent above it (round up, not "add a cent").
      expect(shownPi - charged.piAmount, c.label).toBeLessThan(0.01);
      // The breakdown adds up to the total it sits under.
      expect(parsePi(subtotal.textContent) + parsePi(fee.textContent), c.label).toBeCloseTo(shownPi, 2);

      closePage();
    }
  });

  it('shows no total at all before dates are chosen (never a placeholder number)', async () => {
    await openPage('');
    await waitForEl('#booking-card');
    expect(container?.querySelector('[data-testid="booking-total"]')).toBeNull();
  });
});
