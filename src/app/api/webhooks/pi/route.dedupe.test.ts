// @vitest-environment node
//
// Pi can deliver the same webhook event twice, and two instances can receive the
// two deliveries at the same moment. The duplicate guard was a read-then-write:
// both deliveries read "not processed", both processed, and a payment could be
// credited twice (DATA-16).
//
// The guard now runs inside a transaction that first takes an advisory lock keyed
// on the payment and the event, and claims the event with an atomic insert. The
// unit cases below cover the lock, the key, the duplicate answer and that a
// different payment is not blocked. The two-deliveries-at-once case needs a real
// Postgres and lives in tests/db/webhook-dedupe.test.ts.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { NextRequest } from 'next/server';

const m = vi.hoisted(() => ({
  findFirst: vi.fn(),
  create: vi.fn(),
  remove: vi.fn(),
  removeMany: vi.fn(),
  executeRaw: vi.fn(),
  transaction: vi.fn(),
  paymentFindFirst: vi.fn(),
  bookingUpdateMany: vi.fn(),
  transition: vi.fn(),
  finalize: vi.fn(),
}));

vi.mock('@/lib/logger', () => ({ logger: { log: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock('@/lib/log-redact', () => ({ safeError: (e: unknown) => e }));
vi.mock('@/lib/pi-network/platform-api', () => ({ verifyPiSignature: () => true }));
vi.mock('@/lib/payments/finalize', () => ({ finalizePayment: m.finalize }));
vi.mock('@/lib/payments/state-machine', () => ({ transitionPayment: m.transition }));
vi.mock('@/lib/db', () => {
  const tx = {
    $executeRaw: m.executeRaw,
    auditLog: { findFirst: m.findFirst, create: m.create, delete: m.remove },
    booking: { updateMany: m.bookingUpdateMany },
    payment: { findFirst: m.paymentFindFirst },
  };
  return {
    TX_MAX_WAIT_MS: 10_000,
    TX_TIMEOUT_MS: 15_000,
    prisma: {
      $transaction: (fn: (t: typeof tx) => unknown) => m.transaction(fn, tx),
      auditLog: { findFirst: m.findFirst, create: m.create, deleteMany: m.removeMany },
      payment: { findFirst: m.paymentFindFirst },
    },
  };
});

import { POST } from '@/app/api/webhooks/pi/route';

const deliver = (identifier: string, event = 'payment_cancelled') =>
  POST(
    new Request('http://localhost/api/webhooks/pi', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-pi-signature': 'sig',
        'x-pi-timestamp': String(Date.now()),
      },
      body: JSON.stringify({ event, payment: { identifier, amount: 1 } }),
    }) as unknown as NextRequest
  );

const lockKeys = () =>
  m.executeRaw.mock.calls.map((call) => (call[0] as TemplateStringsArray).join('?') + ' | ' + JSON.stringify(call.slice(1)));

beforeEach(() => {
  vi.clearAllMocks();
  m.transaction.mockImplementation(async (fn: (t: unknown) => unknown, tx: unknown) => fn(tx));
  m.findFirst.mockResolvedValue(null);
  m.create.mockResolvedValue({ id: 'log1' });
  m.remove.mockResolvedValue({ id: 'claim1' });
  m.removeMany.mockResolvedValue({ count: 1 });
  m.executeRaw.mockResolvedValue(undefined);
  m.paymentFindFirst.mockResolvedValue({ id: 'pay1', bookingId: 'b1' });
  m.bookingUpdateMany.mockResolvedValue({ count: 1 });
  m.transition.mockResolvedValue(true);
});

describe('two deliveries of the same event', () => {
  it('takes a lock keyed on the payment and the event before it looks for a duplicate', async () => {
    await deliver('pi_1');

    expect(m.executeRaw).toHaveBeenCalled();
    const key = lockKeys()[0];
    expect(key).toContain('pg_advisory_xact_lock');
    expect(key).toContain('pi_1:payment_cancelled');
    expect(m.executeRaw.mock.invocationCallOrder[0]).toBeLessThan(m.findFirst.mock.invocationCallOrder[0]);
  });

  it('claims the event before it processes it, so a killed delivery leaves a claim', async () => {
    await deliver('pi_1');

    const claim = m.create.mock.calls[0][0].data;
    expect(claim.action).toBe('pi_webhook_claimed');
    expect(claim.entityId).toBe('pi_1:payment_cancelled');
    expect(m.create.mock.invocationCallOrder[0]).toBeLessThan(m.transition.mock.invocationCallOrder[0]);
  });

  it('answers Already processed when the event is already in the log', async () => {
    m.findFirst.mockResolvedValue({ id: 'log0' });

    const res = await deliver('pi_1');

    expect(res.status).toBe(200);
    expect((await res.json()).message).toBe('Already processed');
    expect(m.transition).not.toHaveBeenCalled();
  });

  it('a second delivery for a different payment is not blocked', async () => {
    await deliver('pi_1');
    await deliver('pi_2');

    const keys = lockKeys();
    expect(keys).toHaveLength(2);
    expect(keys[0]).toContain('pi_1:payment_cancelled');
    expect(keys[1]).toContain('pi_2:payment_cancelled');
    expect(keys[0]).not.toBe(keys[1]);
    expect(m.transition).toHaveBeenCalledTimes(2);
  });
});

// The window this block exists for: the *processed* row is written after the
// work, outside the lock, so a guard that looks only for it lets two deliveries
// that arrive together both through. Run 52852569610 on head 91e6a84 answered 0
// of 2 deliveries "Already processed" for that reason, and the same head had
// passed the run before. These cases hold the claim row, which is written inside
// the lock, to be the duplicate marker.
describe('a delivery that arrives while the first one is still processing', () => {
  it('is refused on the claim, before the first delivery has recorded an outcome', async () => {
    m.findFirst
      .mockResolvedValueOnce(null) // no processed row yet: the first is mid-flight
      .mockResolvedValueOnce({ id: 'claim1', createdAt: new Date() }); // its claim

    const res = await deliver('pi_1');

    expect(res.status).toBe(200);
    expect((await res.json()).message).toBe('Already processed');
    expect(m.transition).not.toHaveBeenCalled();
    expect(m.paymentFindFirst).not.toHaveBeenCalled();
  });

  it('takes over a claim left behind by a delivery that died, instead of dropping the event', async () => {
    const stale = new Date(Date.now() - 6 * 60 * 1000);
    m.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 'claim1', createdAt: stale });

    const res = await deliver('pi_1');

    expect(m.remove).toHaveBeenCalledWith({ where: { id: 'claim1' } });
    expect(m.transition).toHaveBeenCalledTimes(1);
    expect((await res.json()).message).toBeUndefined();
  });

  it('releases its own claim when processing fails, so a retry is not answered Already processed', async () => {
    m.transition.mockRejectedValue(new Error('deadlock'));

    const res = await deliver('pi_1');

    expect(res.status).toBe(500);
    expect(m.removeMany).toHaveBeenCalledWith({
      where: { action: 'pi_webhook_claimed', entityType: 'payment', entityId: 'pi_1:payment_cancelled' },
    });
  });
});
