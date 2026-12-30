// src/app/[locale]/admin/refunds/page.tsx
//
// The refund queue, as a page. GET /api/admin/refunds was the only way to read
// it, and with ADMIN_EMAIL unset a request reached nobody and nothing in the app
// showed it. This is a server component: no client JS, no mutations.
//
// Under the decided model the app holds no booking money, so this queue lists
// the app's OWN fee payments and refunds, not a settlement ledger for hotels.
import { notFound } from 'next/navigation';
import { Prisma } from '@prisma/client';
import { requireAdmin } from '@/lib/auth/guards';
import { prisma } from '@/lib/db';

export const dynamic = 'force-dynamic';

interface Props {
  params: Promise<{ locale: string }>;
}

const QUEUE_STATES = {
  requested: { refundRequestedAt: { not: null }, refundedAt: null, refundProcessingAt: null },
  review: { metadata: { path: ['needsReview'], not: Prisma.DbNull } },
} as const;

export default async function AdminRefundsPage({ params }: Props) {
  const { locale } = await params;

  const guard = await requireAdmin();
  if ('response' in guard) {
    // A normal user is not told the page exists: notFound, and nothing from the
    // queue is read or rendered.
    notFound();
  }

  const payments = await prisma.payment.findMany({
    where: { OR: [QUEUE_STATES.requested, QUEUE_STATES.review] },
    orderBy: { refundRequestedAt: 'asc' },
    take: 100,
    select: {
      id: true,
      amount: true,
      bookingId: true,
      refundRequestedAt: true,
      refundProcessingAt: true,
      refundedAt: true,
      metadata: true,
      booking: { select: { bookingCode: true } },
    },
  });

  const stateOf = (p: (typeof payments)[number]) => {
    const meta = (p.metadata ?? {}) as { needsReview?: unknown };
    if (meta.needsReview) {return 'review';}
    if (p.refundProcessingAt) {return 'sending';}
    if (p.refundedAt) {return 'refunded';}
    return 'requested';
  };

  // The [locale] layout already renders the page landmark; a second one here
  // gave the page two of them.
  return (
    <div style={{ maxWidth: 900, margin: '0 auto', padding: '2rem 1rem' }}>
      <h1 style={{ fontSize: '1.5rem', marginBottom: '0.25rem' }}>Refund queue</h1>
      <p style={{ color: '#6b7280', marginBottom: '1.5rem' }}>
        The app&apos;s own payments: booking fees and refunds it owes. Hotel settlement happens
        outside this app, so nothing here is a hotel ledger.
      </p>

      {payments.length === 0 ? (
        <p>Nothing waiting.</p>
      ) : (
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ textAlign: 'left', borderBottom: '1px solid #e5e7eb' }}>
              <th style={{ padding: '0.5rem 0' }}>Booking</th>
              <th style={{ padding: '0.5rem 0' }}>Amount (Pi)</th>
              <th style={{ padding: '0.5rem 0' }}>Requested</th>
              <th style={{ padding: '0.5rem 0' }}>State</th>
            </tr>
          </thead>
          <tbody>
            {payments.map((p) => (
              <tr key={p.id} style={{ borderBottom: '1px solid #f3f4f6' }}>
                <td style={{ padding: '0.5rem 0' }}>
                  <a href={`/${locale}/bookings`}>{p.booking?.bookingCode ?? p.bookingId ?? p.id}</a>
                </td>
                <td style={{ padding: '0.5rem 0' }}>{p.amount}</td>
                <td style={{ padding: '0.5rem 0' }}>
                  {p.refundRequestedAt ? p.refundRequestedAt.toISOString().slice(0, 10) : '—'}
                </td>
                <td style={{ padding: '0.5rem 0' }}>{stateOf(p)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
