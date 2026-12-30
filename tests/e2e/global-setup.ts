// tests/e2e/global-setup.ts
//
// The harness starts from a known database: emptied, then seeded with the
// smallest set of rows the pages need, plus one confirmed booking. The guard in
// tests/db/helpers.ts refuses anything that is not a local Postgres.
import { writeFileSync } from 'node:fs';
import { assertLocalDatabase, prisma, resetDb, seedMinimal } from '../db/helpers';

/** Where the seeded ids are handed to the browser tests. */
export const SEED_FILE = '/tmp/va-e2e-seed.json';

export default async function globalSetup(): Promise<void> {
  assertLocalDatabase();
  await resetDb();
  const { userId, hotelId, bookingId } = await seedMinimal();
  await prisma.booking.update({
    where: { id: bookingId },
    data: { status: 'confirmed', paymentStatus: 'paid' },
  });
  // The detail-page measurements need a real id; guessing one or scraping the
  // list page both failed, so the seed writes what it created.
  writeFileSync(SEED_FILE, JSON.stringify({ userId, hotelId, bookingId }), 'utf8');
  await prisma.$disconnect();
}
