// @vitest-environment node
//
// The admin's only signal that a refund was requested is one email, sent
// fire-and-forget from a background task. If SendGrid hangs, the send never
// resolves, nothing is logged as failed, and the request sits invisible: the
// traveller waits, the admin never hears, and nobody knows. A send is now
// bounded, and a failure is recorded so the cron can retry it (DATA-9).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const m = vi.hoisted(() => ({ send: vi.fn(), auditCreate: vi.fn() }));

vi.mock('@sendgrid/mail', () => ({ default: { setApiKey: vi.fn(), send: m.send } }));
vi.mock('@/lib/logger', () => ({ logger: { log: vi.fn(), warn: vi.fn(), error: vi.fn() } }));
vi.mock('@/lib/db', () => ({
  TX_MAX_WAIT_MS: 10_000,
  TX_TIMEOUT_MS: 15_000,
  prisma: { auditLog: { create: m.auditCreate } },
}));

import { sendRefundRequestEmail } from '@/lib/email/notifications';

const details = {
  bookingId: 'b1',
  bookingCode: 'VA-123',
  itemName: 'Test Hotel',
  userEmail: 'guest@example.test',
  userName: 'Guest',
  amount: 31.4,
  currency: 'PI',
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'Date'] });
  process.env.SENDGRID_API_KEY = 'SG.test';
  m.send.mockReset();
  m.auditCreate.mockReset();
  m.auditCreate.mockResolvedValue({ id: 'a1' });
});

afterEach(() => {
  vi.useRealTimers();
  delete process.env.SENDGRID_API_KEY;
});

describe('a timed-out send is recorded so the cron can retry it', () => {
  it('a timed-out send is recorded so the cron can retry it', async () => {
    m.send.mockReturnValue(new Promise(() => {})); // never resolves

    const pending = sendRefundRequestEmail('admin@example.test', details);
    await vi.advanceTimersByTimeAsync(10_000);
    const sent = await pending;

    expect(sent).toBe(false);
    expect(m.auditCreate).toHaveBeenCalledTimes(1);
    const row = m.auditCreate.mock.calls[0][0].data;
    expect(row.action).toBe('email_failed');
    expect(row.entityType).toBe('email');
    // The booking, not the address, is the key the retry needs.
    expect(row.entityId).toBe('VA-123');
    const changes = JSON.parse(row.changes);
    expect(changes.type).toBe('refund_request');
    // The address is redacted to its domain: a build log or an audit table is
    // not the place for a person's address.
    expect(changes.to).toBe('example.test');
    expect(row.changes).not.toContain('guest@');
  });

  it('a send that works records nothing and resolves true', async () => {
    m.send.mockResolvedValue([{ statusCode: 202 }]);

    const sent = await sendRefundRequestEmail('admin@example.test', details);

    expect(sent).toBe(true);
    expect(m.auditCreate).not.toHaveBeenCalled();
  });
});
