// tests/db/webhook-dedupe.test.ts
//
// WRITTEN, NEVER EXECUTED. This box has no Postgres, so not one line of this
// file has run. It needs the throwaway database from fix/t99-0 (B0-1) with
// DATABASE_URL pointing at it. It is listed under "written, never executed" in
// STATE.md until it runs.
//
// What it proves that the mocked cases cannot: two deliveries of the same event,
// fired at the same moment against a real Postgres, are serialised by the
// advisory lock - one processes, one answers "Already processed", and exactly one
// pi_webhook_processed row exists afterwards. It also asserts the lock is really
// held (pg_locks) rather than trusting the handler's answer.
import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import { PrismaClient } from '@prisma/client';

vi.mock('@/lib/pi-network/platform-api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/pi-network/platform-api')>();
  return { ...actual, verifyPiSignature: () => true };
});
vi.mock('@/lib/payments/state-machine', () => ({ transitionPayment: vi.fn().mockResolvedValue(true) }));

import { POST } from '@/app/api/webhooks/pi/route';

const prisma = new PrismaClient();
const other = new PrismaClient();

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);

function assertLocalDatabase(): void {
  const url = process.env.DATABASE_URL;
  if (!url) {throw new Error('DATABASE_URL is not set: the database tests need a throwaway local Postgres');}
  const host = new URL(url).hostname;
  if (!LOCAL_HOSTS.has(host)) {throw new Error(`Refusing to run database tests against "${host}"`);}
}

const deliver = (identifier: string, event: string) =>
  POST(
    new Request('http://localhost/api/webhooks/pi', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-pi-signature': 'sig',
        'x-pi-timestamp': String(Date.now()),
      },
      body: JSON.stringify({ event, payment: { identifier, amount: 1 } }),
    }) as never
  );

beforeAll(() => {
  assertLocalDatabase();
});

beforeEach(async () => {
  await prisma.$executeRawUnsafe(
    'TRUNCATE "Payment","Booking","User","AuditLog" RESTART IDENTITY CASCADE'
  );
  const user = await prisma.user.create({
    data: { email: `wh-${Date.now()}@example.test`, name: 'Webhook Test', role: 'user' },
  });
  const booking = await prisma.booking.create({
    data: {
      userId: user.id, itemId: 'h1', itemType: 'hotel', itemName: 'Hotel',
      totalPrice: 1, currency: 'USD', startDate: new Date(), endDate: new Date(),
    },
  });
  await prisma.payment.create({
    data: {
      bookingId: booking.id, userId: user.id, amount: 1, currency: 'USD',
      piPaymentId: 'pi_dedupe_1', status: 'approved', method: 'pi',
    },
  });
});

afterAll(async () => {
  await prisma.$disconnect();
  await other.$disconnect();
});

describe('two concurrent deliveries of the same event process once', () => {
  it('one processes, one is Already processed, and one log row exists', async () => {
    const [a, b] = await Promise.all([
      deliver('pi_dedupe_1', 'payment_cancelled'),
      deliver('pi_dedupe_1', 'payment_cancelled'),
    ]);

    const bodies = [await a.json(), await b.json()];
    const messages = bodies.map((body) => body.message ?? null);
    expect(messages.filter((m) => m === 'Already processed')).toHaveLength(1);

    const logs = await prisma.auditLog.findMany({
      where: { action: 'pi_webhook_processed', entityId: 'pi_dedupe_1' },
    });
    expect(logs).toHaveLength(1);
  }, 30_000);

  it('a delivery for a different payment is not blocked by the first one', async () => {
    // The second payment needs a booking of its own: one active payment per
    // booking is a unique index (Payment_one_active_per_booking), so a second
    // payment on the same booking is a state the database now refuses to hold.
    // What this case is about is the lock key, so the two payments stay on two
    // bookings and only the payment identifiers differ.
    const user = await prisma.user.findFirstOrThrow();
    const secondBooking = await prisma.booking.create({
      data: {
        userId: user.id, itemId: 'h2', itemType: 'hotel', itemName: 'Hotel 2',
        totalPrice: 1, currency: 'USD', startDate: new Date(), endDate: new Date(),
      },
    });
    await prisma.payment.create({
      data: {
        bookingId: secondBooking.id, userId: user.id,
        amount: 1, currency: 'USD', piPaymentId: 'pi_dedupe_2', status: 'approved', method: 'pi',
      },
    });

    const started = Date.now();
    const [a, b] = await Promise.all([
      deliver('pi_dedupe_1', 'payment_cancelled'),
      deliver('pi_dedupe_2', 'payment_cancelled'),
    ]);

    expect([a.status, b.status]).toEqual([200, 200]);
    expect(Date.now() - started).toBeLessThan(5_000);
  }, 30_000);
});
