// @vitest-environment node
//
// Beyond the prescription, found while doing PI-6: two email buttons hardcoded
// `https://va-pied.vercel.app`, the testnet deployment. A real person's booking
// confirmation and welcome email pointed them at a host this deployment does not
// serve, and at the other network. Both read the canonical base now.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const m = vi.hoisted(() => ({ send: vi.fn(), setApiKey: vi.fn(), headers: vi.fn() }));

vi.mock('@sendgrid/mail', () => ({ default: { send: m.send, setApiKey: m.setApiKey } }));
vi.mock('next/headers', () => ({ headers: m.headers }));

import { sendBookingConfirmation, sendWelcomeEmail } from '@/lib/email/notifications';

const htmlSent = () => String(m.send.mock.calls[0][0].html ?? '');

beforeEach(() => {
  vi.stubEnv('SENDGRID_API_KEY', 'SG.test');
  vi.stubEnv('NEXTAUTH_URL', 'https://va-mainnet.vercel.app');
  m.send.mockResolvedValue({});
  m.headers.mockResolvedValue(new Headers({ host: 'va-mainnet.vercel.app' }));
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('links inside the emails', () => {
  it('points the booking button at the canonical site', async () => {
    await sendBookingConfirmation('a@example.com', 'BK-1', 'Hotel', 'Person', '2026-01-01', '2026-01-02', 1);

    const html = htmlSent();
    expect(html).toContain('href="https://va-mainnet.vercel.app/en/dashboard"');
    expect(html).not.toContain('va-pied');
  });

  it('points the welcome button at the canonical site', async () => {
    await sendWelcomeEmail('a@example.com', 'Person');

    const html = htmlSent();
    expect(html).toContain('href="https://va-mainnet.vercel.app"');
    expect(html).not.toContain('va-pied');
  });

  it('falls back to the request host when no canonical URL is configured', async () => {
    vi.stubEnv('NEXTAUTH_URL', '');
    vi.stubEnv('NEXT_PUBLIC_APP_URL', '');

    await sendWelcomeEmail('a@example.com', 'Person');

    expect(htmlSent()).toContain('href="https://va-mainnet.vercel.app"');
  });

  it('leaves the button out rather than sending someone to the wrong host', async () => {
    vi.stubEnv('NEXTAUTH_URL', '');
    vi.stubEnv('NEXT_PUBLIC_APP_URL', '');
    m.headers.mockRejectedValue(new Error('no request scope'));

    await sendWelcomeEmail('a@example.com', 'Person');

    const html = htmlSent();
    expect(html).not.toContain('va-pied');
    expect(html).not.toContain('Start Exploring');
  });
});
