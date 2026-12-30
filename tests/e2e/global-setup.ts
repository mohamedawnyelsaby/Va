// tests/e2e/global-setup.ts
//
// The harness starts from a known database: emptied, then seeded with the
// smallest set of rows the pages need, plus one confirmed booking. The guard in
// tests/db/helpers.ts refuses anything that is not a local Postgres.
import { assertLocalDatabase, prisma, resetDb, seedMinimal } from '../db/helpers';

export default async function globalSetup(): Promise<void> {
  assertLocalDatabase();
  await resetDb();
  const { bookingId } = await seedMinimal();
  await prisma.booking.update({
    where: { id: bookingId },
    data: { status: 'confirmed', paymentStatus: 'paid' },
  });
  await prisma.$disconnect();
}
