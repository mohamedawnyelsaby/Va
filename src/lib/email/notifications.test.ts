// @vitest-environment node
//
// The mailer is handed the recipient address and a subject that can carry a
// booking code. Neither belongs in the log: the log records that an email of a
// given type went out, and nothing that identifies the person or the booking.
import { describe, it, expect, vi, afterEach } from 'vitest';

const m = vi.hoisted(() => ({ send: vi.fn(), setApiKey: vi.fn() }));

vi.mock('@sendgrid/mail', () => ({ default: { send: m.send, setApiKey: m.setApiKey } }));

import {
  sendBookingConfirmation,
  sendRefundRequestEmail,
} from '@/lib/email/notifications';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const capture = (level: 'log' | 'warn' | 'error') => {
  const spy = vi.spyOn(console, level).mockImplementation(() => undefined);
  return () => spy.mock.calls.map((c) => c.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' ')).join('\n');
};

describe('email logs', () => {
  it('logs the email type, never the recipient address', async () => {
    vi.stubEnv('SENDGRID_API_KEY', 'SG.test');
    m.send.mockResolvedValue({});

    const read = capture('log');
    await sendBookingConfirmation(
      'victim@example.com',
      'BK-9F2A17',
      'A Hotel',
      'A Person',
      '2026-01-01',
      '2026-01-02',
      1
    );
    const logged = read();

    expect(logged).toContain('booking_confirmation');
    expect(logged).not.toContain('victim@example.com');
  });

  it('never logs a subject that carries a booking code', async () => {
    vi.stubEnv('SENDGRID_API_KEY', 'SG.test');
    m.send.mockResolvedValue({});

    const read = capture('log');
    await sendRefundRequestEmail('admin@vatravel.com', {
      bookingId: 'b1',
      bookingCode: 'BK-9F2A17',
      itemName: 'A Hotel',
      userEmail: 'victim@example.com',
      userName: 'A Person',
      amount: 1,
      currency: 'PI',
    });
    const logged = read();

    expect(logged).toContain('refund_request');
    expect(logged).not.toContain('BK-9F2A17');
    expect(logged).not.toContain('admin@vatravel.com');
  });

  it('never logs the recipient when the send fails', async () => {
    vi.stubEnv('SENDGRID_API_KEY', 'SG.test');
    m.send.mockRejectedValue(new Error('SendGrid rejected the message for victim@example.com'));

    const read = capture('error');
    await sendBookingConfirmation(
      'victim@example.com',
      'BK-9F2A17',
      'A Hotel',
      'A Person',
      '2026-01-01',
      '2026-01-02',
      1
    );
    const logged = read();

    expect(logged).toContain('booking_confirmation');
    expect(logged).not.toContain('victim@example.com');
  });
});
