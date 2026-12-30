// tests/e2e/global-setup.ts
//
// The harness starts from a known database: emptied, then seeded with the
// smallest set of rows the pages need, plus one confirmed booking. The guard in
// tests/db/helpers.ts refuses anything that is not a local Postgres.
import { writeFileSync } from 'node:fs';
import { encode } from 'next-auth/jwt';
import { assertLocalDatabase, prisma, resetDb, seedMinimal } from '../db/helpers';
import { sessionVersion } from '../../src/lib/auth/session-version';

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
  // A real session, minted the way the app mints one: the same secret the e2e
  // job builds with, and the claims the jwt callback writes at sign-in. The
  // protected pages cannot be measured without it, and forging a session by
  // hand would test something the app never produces.
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: { id: true, email: true, name: true, role: true, tier: true, password: true, sessionVersion: true },
  });
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret) {throw new Error('NEXTAUTH_SECRET is not set: the harness cannot mint a session');}
  const sessionCookie = await encode({
    token: {
      sub: user.id,
      id: user.id,
      email: user.email,
      name: user.name ?? undefined,
      role: user.role,
      tier: user.tier,
      sv: sessionVersion(user.password),
      sessionVersion: user.sessionVersion ?? 0,
    },
    secret,
  });

  // The detail-page measurements need a real id; guessing one or scraping the
  // list page both failed, so the seed writes what it created.
  writeFileSync(SEED_FILE, JSON.stringify({ userId, hotelId, bookingId, sessionCookie }), 'utf8');
  await prisma.$disconnect();
}
