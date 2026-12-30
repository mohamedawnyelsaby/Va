// @vitest-environment node
//
// The queue is a new admin surface, so it is a new place payment data could
// leak. An admin sees booking code, amount, requested date and state; everyone
// else sees the guard's refusal and nothing from the queue (PAY-17).
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';


const m = vi.hoisted(() => ({ requireAdmin: vi.fn(), findMany: vi.fn() }));

vi.mock('@/lib/auth/guards', () => ({ requireAdmin: m.requireAdmin }));
// A normal user gets a 404 from the page, not the guard's JSON: the queue does
// not advertise itself. In a unit test notFound() throws.
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND');
  },
}));
vi.mock('@/lib/db', () => ({ TX_MAX_WAIT_MS: 10_000, TX_TIMEOUT_MS: 15_000, prisma: { payment: { findMany: m.findMany } } }));

import AdminRefundsPage from './page';

const render = async () =>
  renderToStaticMarkup(
    (await AdminRefundsPage({ params: Promise.resolve({ locale: 'en' }) })) as React.ReactElement
  );

beforeEach(() => {
  vi.clearAllMocks();
  m.findMany.mockResolvedValue([
    {
      id: 'p1',
      amount: 31.4,
      bookingId: 'b1',
      refundRequestedAt: new Date('2026-12-20T10:00:00Z'),
      refundProcessingAt: null,
      refundedAt: null,
      metadata: {},
      booking: { bookingCode: 'VA-777' },
    },
  ]);
});

describe('the refund queue page', () => {
  it('renders the queue for an admin', async () => {
    m.requireAdmin.mockResolvedValue({ userId: 'admin1', role: 'admin' });

    const html = await render();

    expect(html).toContain('VA-777');
    expect(html).toContain('31.4');
    expect(html).toContain('2026-12-20');
    expect(html).toContain('requested');
    // It says what it is: the app's own fees, not a hotel ledger.
    expect(html).toContain('Hotel settlement happens outside this app');
  });

  it('refuses everyone else and renders nothing sensitive', async () => {
    m.requireAdmin.mockResolvedValue({ response: { status: 403 } });

    await expect(
      AdminRefundsPage({ params: Promise.resolve({ locale: 'en' }) })
    ).rejects.toThrow('NEXT_NOT_FOUND');
    expect(m.findMany).not.toHaveBeenCalled();
  });
});
