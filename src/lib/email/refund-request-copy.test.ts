// @vitest-environment node
//
// The refund request email told an admin there was no automated refund path,
// while processRefund exists and sends when REFUNDS_AUTO_SEND is on. An admin
// reading that line refunds by hand for money the app could have sent (PAY-16).
import { describe, it, expect, vi, beforeEach } from 'vitest';

const m = vi.hoisted(() => ({ send: vi.fn(), setApiKey: vi.fn() }));

vi.mock('@sendgrid/mail', () => ({ default: { setApiKey: m.setApiKey, send: m.send } }));
vi.mock('@/lib/logger', () => ({ logger: { log: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

import { sendRefundRequestEmail } from '@/lib/email/notifications';

beforeEach(() => {
  vi.clearAllMocks();
  process.env.SENDGRID_API_KEY = 'SG.test';
  m.send.mockResolvedValue({});
});

describe('the refund request email', () => {
  it('the refund email no longer claims there is no automated path', async () => {
    await sendRefundRequestEmail('admin@example.test', {
      bookingId: 'b1',
      bookingCode: 'C-1',
      itemName: 'Hotel',
      userEmail: 'guest@example.test',
      userName: 'Guest',
      amount: 31.4,
      currency: 'PI',
    });

    const body = JSON.stringify(m.send.mock.calls[0]?.[0] ?? {});
    expect(body).toContain('REFUNDS_AUTO_SEND');
    expect(body).not.toContain('no automated refund path');
  });
});
