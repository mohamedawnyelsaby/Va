// tests/db/helpers.ts
//
// Everything the database-backed tests share. Every file under tests/db runs
// against a throwaway Postgres, and the guard below is what keeps it that way:
// a DATABASE_URL that is not localhost is refused before a single statement is
// sent, so a misconfigured run can never truncate or seed a real database.
import { PrismaClient } from '@prisma/client';

export const prisma = new PrismaClient();

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);

/** Throws unless DATABASE_URL points at a local Postgres. Call it in beforeAll. */
export function assertLocalDatabase(): void {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error('DATABASE_URL is not set: the database tests need a throwaway local Postgres');
  }
  let host: string;
  try {
    host = new URL(url).hostname;
  } catch {
    throw new Error('DATABASE_URL is not a URL');
  }
  if (!LOCAL_HOSTS.has(host)) {
    throw new Error(`Refusing to run database tests against "${host}": only a local Postgres is allowed`);
  }
}

/** Empties every table the app writes, so each test starts from nothing. */
export async function resetDb(): Promise<void> {
  assertLocalDatabase();
  await prisma.$executeRawUnsafe(
    'TRUNCATE "User","Booking","Payment","PaymentEvent","Hotel","City","Review","Trip","Preference","SecurityLog","AuditLog","Favorite","Attraction","Restaurant" RESTART IDENTITY CASCADE'
  );
}

/** The smallest set of rows a page needs to render: a user, a city, a hotel with one room type, a booking. */
export async function seedMinimal(): Promise<{ userId: string; hotelId: string; bookingId: string }> {
  assertLocalDatabase();
  const user = await prisma.user.create({
    data: { email: 'db-test@example.test', name: 'DB Test', role: 'user' },
  });
  const city = await prisma.city.create({
    data: {
      name: 'Test City', slug: `test-city-${Date.now()}`, country: 'Egypt', countryCode: 'EG',
      latitude: 31.04, longitude: 31.38, timezone: 'Africa/Cairo', currency: 'EGP', language: 'ar',
      images: [],
    },
  });
  const hotel = await prisma.hotel.create({
    data: {
      name: 'Test Hotel', description: 'A hotel that exists only for tests.', address: '1 Test Street',
      // Real inventory, not a demo row: GET /api/hotels/[id] refuses a hotel with
      // no supplier and no externalRef, and a hotel the detail page cannot fetch
      // renders its "not found" state - which is what FE-21 measured for 15
      // seconds and reported as "the page drew no breadcrumb arrow".
      supplier: 'test-harness', externalRef: 'test-hotel-1',
      city: city.name, cityId: city.id, country: city.country, latitude: 31.04, longitude: 31.38,
      starRating: 4, amenities: ['wifi'], roomTypes: [{ name: 'Double', price: 100, capacity: 2 }],
      pricePerNight: 100, currency: 'USD', images: [],
    },
  });
  const booking = await prisma.booking.create({
    data: {
      userId: user.id, itemId: hotel.id, itemType: 'hotel', itemName: hotel.name,
      totalPrice: 200, currency: 'USD', hotelId: hotel.id,
      startDate: new Date('2027-01-10T00:00:00Z'), endDate: new Date('2027-01-12T00:00:00Z'),
    },
  });
  return { userId: user.id, hotelId: hotel.id, bookingId: booking.id };
}
