// @vitest-environment node
//
// A refund-request email that timed out is recorded, and this sweep is what
// picks it up: one attempt per failed email, and a second run does nothing
// because the retry marker is written before the send (DATA-9).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { NextRequest } from 'next/server';

const m = vi.hoisted(() => ({
  findMany: vi.fn(),
  create: vi.fn(),
  findUnique: vi.fn(),
  paymentFindFirst: vi.fn(),
  send: vi.fn(),
}));

vi.mock('@/lib/monitoring/sentry', () => ({ captureException: vi.fn() }));
vi.mock('@/lib/logger', () => ({ logger: { log: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock('@/lib/log-redact', () => ({ safeError: (e: unknown) => e }));
vi.mock('@/lib/pi-network/platform-api', () => ({ getPayment: vi.fn() }));
vi.mock('@/lib/payments/reconcile', () => ({
  reconcilePiPayment: vi.fn(),
  flagPaymentForReview: vi.fn(),
  STUCK_AFTER_MS: 3_600_000,
  REVIEW_REASON: { piUnreachable: 'Pi could not be asked about this payment' },
}));
vi.mock('@/lib/email/notifications', () => ({ sendRefundRequestEmail: m.send }));
vi.mock('@/lib/db', () => ({
  TX_MAX_WAIT_MS: 10_000,
  TX_TIMEOUT_MS: 15_000,
  prisma: {
    auditLog: { findMany: m.findMany, create: m.create },
    booking: { findUnique: m.findUnique },
    payment: { findFirst: m.paymentFindFirst, findMany: vi.fn().mockResolvedValue([]), updateMany: vi.fn() },
  },
}));

import { retryFailedEmails } from '@/lib/email/retry';

const SECRET = 'test-cron-secret-value';

const failedRow = {
  id: 'log1',
  action: 'email_failed',
  entityType: 'email',
  entityId: 'VA-123',
  changes: JSON.stringify({ type: 'refund_request', to: 'example.test', subject: 'Refund requested — VA-123', at: new Date().toISOString() }),
  createdAt: new Date(Date.now() - 10 * 60 * 1000),
};

beforeEach(() => {
  vi.clearAllMocks();
  process.env.ADMIN_EMAIL = 'admin@example.test';
  process.env.CRON_SECRET = SECRET;
  m.findMany.mockImplementation(async ({ where }: { where: Record<string, unknown> }) =>
    where.action === 'email_failed' ? [failedRow] : []
  );
  m.create.mockResolvedValue({ id: 'log2' });
  m.findUnique.mockResolvedValue({
    id: 'b1',
    bookingCode: 'VA-123',
    itemName: 'Test Hotel',
    user: { email: 'guest@example.test', name: 'Guest', piWalletId: null },
  });
  m.paymentFindFirst.mockResolvedValue({ amount: 31.4, piTxid: 'tx1' });
  m.send.mockResolvedValue(true);
});

afterEach(() => {
  delete process.env.ADMIN_EMAIL;
  delete process.env.CRON_SECRET;
});

describe('one retry per failed email', () => {
  it('one retry per run, and the marker is written before the send', async () => {
    const attempted = await retryFailedEmails();

    expect(attempted).toBe(1);
    expect(m.send).toHaveBeenCalledTimes(1);
    const marker = m.create.mock.calls[0][0].data;
    expect(marker.action).toBe('email_retried');
    expect(marker.entityId).toBe('VA-123');
    expect(m.create.mock.invocationCallOrder[0]).toBeLessThan(m.send.mock.invocationCallOrder[0]);
  });

  it('a second run does nothing, because the marker is already there', async () => {
    await retryFailedEmails();

    // The second run's "already retried" query now returns the marker.
    m.findMany.mockImplementation(async ({ where }: { where: Record<string, unknown> }) =>
      where.action === 'email_failed' ? [failedRow] : [{ entityId: 'VA-123' }]
    );
    const second = await retryFailedEmails();

    expect(second).toBe(0);
    expect(m.send).toHaveBeenCalledTimes(1);
  });

  it('does nothing when ADMIN_EMAIL is not configured', async () => {
    delete process.env.ADMIN_EMAIL;

    const attempted = await retryFailedEmails();

    expect(attempted).toBe(0);
    expect(m.send).not.toHaveBeenCalled();
  });

  it('a retry that also fails leaves the marker in place, so the next run does not re-send', async () => {
    m.send.mockResolvedValue(false);

    const first = await retryFailedEmails();

    expect(first).toBe(1);
    const actions = m.create.mock.calls.map((c) => c[0].data.action);
    // Marker first, then the second failure. The marker is not removed.
    expect(actions[0]).toBe('email_retried');
    expect(actions[1]).toBe('email_failed');
    expect(actions).not.toContain('email_retried_cleared');
    const second = m.create.mock.calls[1][0].data;
    expect(second.entityId).toBe('VA-123:attempt-2');
    expect(JSON.parse(second.changes).attempts).toBe(2);

    // And the next run sees the marker and sends nothing at all.
    m.findMany.mockImplementation(async ({ where }: { where: Record<string, unknown> }) =>
      where.action === 'email_failed' ? [failedRow] : [{ entityId: 'VA-123' }]
    );
    const next = await retryFailedEmails();

    expect(next).toBe(0);
    expect(m.send).toHaveBeenCalledTimes(1);
  });
});
