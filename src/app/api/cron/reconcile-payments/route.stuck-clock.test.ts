// @vitest-environment node
//
// The stuck-payment clock must not be resettable by the sweep that reads it.
//
// These tests drive the real cron route and the real reconcile code against a
// fake database that behaves like the real one where it matters: the claim is
// an atomic updateMany that writes Payment.updatedAt, and status changes are
// recorded as PaymentEvent rows.
//
// Without the fix, the hour is measured against updatedAt, so every pass pushes
// the clock forward and the threshold is never reached at any cadence faster
// than an hour: the approved payment is never closed (test 1), and the review
// marker never fires (test 2).
/* eslint-disable @typescript-eslint/no-explicit-any -- this file is a test double for the Prisma client; the mock signatures are deliberately loose and the behaviour is pinned by the assertions below, not by the types. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { NextRequest } from 'next/server';

const h = vi.hoisted(() => ({
  now: new Date('2026-12-18T09:00:00.000Z'),
  payments: [] as Array<Record<string, unknown>>,
  events: [] as Array<Record<string, unknown>>,
  getPayment: vi.fn(),
  cancelPayment: vi.fn(),
  completePayment: vi.fn(),
  transition: vi.fn(),
  bookingUpdate: vi.fn(),
  captureException: vi.fn(),
  markerWrites: 0,
}));

vi.mock('@/lib/monitoring/sentry', () => ({
  captureException: h.captureException,
  captureMessage: vi.fn(),
}));
vi.mock('@/lib/logger', () => ({ logger: { log: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock('@/lib/pi-network/platform-api', () => ({
  getPayment: h.getPayment,
  cancelPayment: h.cancelPayment,
  completePayment: h.completePayment,
}));
vi.mock('@/lib/payments/finalize', () => ({ finalizePayment: vi.fn() }));
// The notice is queued after the response; here it runs inline so nothing is
// left pending when the test ends.
vi.mock('@/lib/after-response', () => ({
  runAfterResponse: (_label: string, task: () => Promise<unknown>) => {
    void Promise.resolve(task()).catch(() => undefined);
  },
}));
vi.mock('@/lib/email/notifications', () => ({ sendBookingCancellation: vi.fn() }));
vi.mock('@/lib/payments/state-machine', () => ({ transitionPayment: h.transition }));

vi.mock('@/lib/db', () => {
  const payment = {
    findMany: async ({ where, take }: { where: Record<string, any>; take: number }) => {
      const statuses: string[] = where.status.in;
      const createdBefore: Date = where.createdAt.lt;
      const updatedBefore: Date = where.updatedAt.lt;
      return h.payments
        .filter(
          (p) =>
            statuses.includes(p.status as string) &&
            p.piPaymentId !== null && p.piPaymentId !== undefined &&
            (p.createdAt as Date) < createdBefore &&
            (p.updatedAt as Date) < updatedBefore
        )
        .sort((a, b) => (a.updatedAt as Date).getTime() - (b.updatedAt as Date).getTime())
        .slice(0, take)
        .map((p) => ({ ...p }));
    },
    // The atomic claim: only a row whose updatedAt is still older than the
    // lease window is claimed, and claiming it writes updatedAt.
    updateMany: async ({ where, data }: { where: Record<string, any>; data: Record<string, any> }) => {
      const row = h.payments.find((p) => p.id === where.id);
      if (!row) {return { count: 0 };}
      if (!(where.status.in as string[]).includes(row.status as string)) {return { count: 0 };}
      if (!((row.updatedAt as Date) < where.updatedAt.lt)) {return { count: 0 };}
      Object.assign(row, data);
      return { count: 1 };
    },
    findUnique: async ({ where, select }: { where: { id: string }; select: Record<string, any> }) => {
      const row = h.payments.find((p) => p.id === where.id);
      if (!row) {return null;}
      if (select.events) {
        return {
          createdAt: row.createdAt,
          events: h.events
            .filter(
              (e) =>
                e.paymentId === row.id &&
                (select.events.where.toStatus.in as string[]).includes(e.toStatus as string)
            )
            .sort((a, b) => (b.createdAt as Date).getTime() - (a.createdAt as Date).getTime())
            .slice(0, 1)
            .map((e) => ({ createdAt: e.createdAt })),
        };
      }
      return { metadata: row.metadata ?? null };
    },
    update: async ({ where, data }: { where: { id: string }; data: Record<string, any> }) => {
      const row = h.payments.find((p) => p.id === where.id);
      if (!row) {throw new Error('no row');}
      if (data.metadata) {h.markerWrites += 1;}
      Object.assign(row, data, { updatedAt: h.now });
      return row;
    },
  };

  const prisma = {
    payment,
    booking: {
      updateMany: h.bookingUpdate,
      // The sweep now tells the traveller its booking was released (PAY-5), so
      // the fake has to answer the read that finds out who to tell.
      findUnique: async () => ({
        bookingCode: 'C1',
        user: { email: 'guest@example.test', name: 'Guest' },
      }),
    },
    // The review marker is one atomic SQL merge now (PAY-14), so the fake has
    // to perform that merge instead of a read-spread-write.
    $executeRaw: async (_strings: TemplateStringsArray, ...values: unknown[]) => {
      const id = values[values.length - 1] as string;
      const row = h.payments.find((p) => p.id === id);
      if (!row) {throw new Error('no row');}
      const payload = JSON.parse(values[0] as string) as Record<string, unknown>;
      if (payload.needsReview) {h.markerWrites += 1;}
      (row as Record<string, unknown>).metadata = {
        ...(((row as Record<string, unknown>).metadata as Record<string, unknown>) ?? {}),
        ...payload,
      };
      return 1;
    },
    $transaction: async (fn: (tx: unknown) => Promise<unknown>) => fn(prisma),
  };
  return { TX_MAX_WAIT_MS: 10_000, TX_TIMEOUT_MS: 15_000, prisma };
});

import { GET } from '@/app/api/cron/reconcile-payments/route';

const SECRET = 'test-cron-secret-value';
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

const call = () =>
  GET(
    new Request('http://localhost/api/cron/reconcile-payments', {
      headers: { authorization: `Bearer ${SECRET}` },
    }) as unknown as NextRequest
  );

/** An approved payment whose row was last touched five hours ago. */
const approvedPayment = () => ({
  id: 'p1',
  bookingId: 'b1',
  status: 'approved',
  amount: 5,
  piPaymentId: 'pi_1',
  createdAt: new Date(h.now.getTime() - 5 * HOUR),
  updatedAt: new Date(h.now.getTime() - 5 * HOUR),
});

const approvedEvent = (hoursAgo: number) => ({
  paymentId: 'p1',
  toStatus: 'approved',
  createdAt: new Date(h.now.getTime() - hoursAgo * HOUR),
});

const piApprovedNoTransaction = () => ({
  identifier: 'pi_1',
  amount: 5,
  direction: 'user_to_app',
  metadata: { paymentId: 'p1' },
  status: { developer_approved: true },
});

const sweepAt = async (minutesLater: number) => {
  h.now = new Date(h.now.getTime() + minutesLater * MINUTE);
  vi.setSystemTime(h.now);
  return (await call()).json();
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(h.now);
  vi.clearAllMocks();
  process.env.CRON_SECRET = SECRET;
  h.payments = [approvedPayment()];
  h.events = [approvedEvent(2)];
  h.getPayment.mockResolvedValue(piApprovedNoTransaction());
  h.cancelPayment.mockResolvedValue(undefined);
  h.transition.mockResolvedValue(true);
  h.bookingUpdate.mockResolvedValue({ count: 1 });
});

afterEach(() => {
  vi.useRealTimers();
  delete process.env.CRON_SECRET;
});

describe('the stuck clock and the sweep schedule', () => {
  it('closes an approved payment with no transaction even though every pass claims it', async () => {
    // Three passes six minutes apart — just past the claim lease, so each one
    // claims the row again and writes updatedAt. A clock read from updatedAt
    // therefore starts over every six minutes and the hour is never reached.
    const first = await sweepAt(0);
    const second = await sweepAt(6);
    const third = await sweepAt(6);

    expect(first.summary).toEqual({ cancelled_stale: 1 });
    expect(second.summary).toEqual({ cancelled_stale: 1 });
    expect(third.summary).toEqual({ cancelled_stale: 1 });
    expect(h.cancelPayment).toHaveBeenCalledTimes(3);
    expect(h.cancelPayment).toHaveBeenCalledWith('pi_1');
    expect(h.transition).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ paymentId: 'p1', to: 'cancelled' })
    );
    expect(h.bookingUpdate).toHaveBeenCalledWith({
      where: { id: 'b1', paymentStatus: { not: 'paid' } },
      data: { status: 'cancelled', paymentStatus: 'failed' },
    });
  });

  it('gives a payment approved half an hour ago its hour, however old the row is', async () => {
    h.events = [approvedEvent(0.5)];
    const body = await sweepAt(0);

    expect(body.summary).toEqual({ pending_transaction: 1 });
    expect(h.cancelPayment).not.toHaveBeenCalled();
    expect(h.transition).not.toHaveBeenCalled();
  });

  it('keeps flagging a payment Pi cannot be asked about on every pass past the hour', async () => {
    h.getPayment.mockRejectedValue(new Error('Pi is down'));
    const first = await sweepAt(0);
    const second = await sweepAt(6);

    expect(first.summary).toEqual({ error: 1 });
    expect(second.summary).toEqual({ error: 1 });
    const marker = h.payments[0].metadata as { needsReview?: { reason?: string } };
    expect(marker.needsReview?.reason).toBe('Pi could not be asked about this payment');
    // One marker write per pass. The second is the one that used to be
    // swallowed: the first pass's claim had just written updatedAt.
    expect(h.markerWrites).toBe(2);
  });
});
