'use client';
// PATH: src/app/[locale]/bookings/page.tsx
//
// A signed-out visitor used to see "No Bookings Yet — start your journey":
// the GET answered 401 and the empty catch turned that into an empty list.
// 401 is now its own state (sign in), a failed request is its own state
// (nothing was changed, retry), and only a real, empty 200 says "no bookings".

import { useCallback, useEffect, useState } from 'react';
import { Calendar, CheckCircle, Clock, AlertCircle, ArrowRight, ChevronLeft, ChevronRight, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { formatCurrency } from '@/lib/utils';
import { formatShortDate } from '@/lib/i18n/formatters';
import { t } from '@/lib/i18n/translations';
import { VG } from '@/lib/tokens';
import { AccentTitle, LoadError, SignInRequired } from '@/components/account/AccountStates';

function SkeletonRow() {
  return (
    <div style={{ background: 'var(--vg-bg-card)', padding: '1.5rem', display: 'flex', gap: '1rem', alignItems: 'center', overflow: 'hidden' }}>
      <div style={{ width: '42px', height: '42px', background: 'var(--vg-bg-surface)', flexShrink: 0, position: 'relative', overflow: 'hidden' }}>
        <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(90deg,transparent,rgba(201,162,39,0.06),transparent)', animation: 'shimmer 1.8s infinite' }} />
      </div>
      <div style={{ flex: 1 }}>
        {[55, 35].map((w, i) => (
          <div key={i} style={{ height: '9px', background: 'var(--vg-bg-surface)', marginBottom: '0.5rem', width: `${w}%`, position: 'relative', overflow: 'hidden' }}>
            <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(90deg,transparent,rgba(201,162,39,0.06),transparent)', animation: `shimmer 1.8s infinite ${i * 0.2}s` }} />
          </div>
        ))}
      </div>
      <style>{'@keyframes shimmer{0%{transform:translateX(-100%)}100%{transform:translateX(100%)}}'}</style>
    </div>
  );
}

function PaginationBar({
  currentPage,
  totalPages,
  onPage,
}: {
  currentPage: number;
  totalPages: number;
  onPage: (p: number) => void;
}) {
  if (totalPages <= 1) {return null;}

  const pages: (number | 'ellipsis')[] = [];
  const delta = 2;
  for (let i = 1; i <= totalPages; i++) {
    if (i === 1 || i === totalPages || (i >= currentPage - delta && i <= currentPage + delta)) {
      pages.push(i);
    } else if (pages[pages.length - 1] !== 'ellipsis') {
      pages.push('ellipsis');
    }
  }

  const btnStyle = (active: boolean): React.CSSProperties => ({
    width: '38px', height: '38px',
    background: active ? 'var(--vg-gold)' : 'none',
    border: `1px solid ${active ? 'var(--vg-gold)' : 'var(--vg-border)'}`,
    color: active ? 'var(--vg-bg)' : 'var(--vg-text-2)',
    fontFamily: 'var(--font-space-mono)',
    fontSize: VG.font.tiny,
    cursor: active ? 'default' : 'pointer',
    transition: 'all 0.2s',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
  });

  return (
    <div style={{ display: 'flex', justifyContent: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
      <button
        onClick={() => onPage(Math.max(1, currentPage - 1))}
        disabled={currentPage === 1}
        style={{ ...btnStyle(false), width: 'auto', padding: '0 0.9rem', opacity: currentPage === 1 ? 0.4 : 1 }}
      >
        <ChevronLeft size={14} />
      </button>

      {pages.map((p, i) =>
        p === 'ellipsis'
          ? <span key={`e${i}`} style={{ fontFamily: 'var(--font-space-mono)', fontSize: VG.font.tiny, color: 'var(--vg-text-3)', padding: '0 0.25rem', display: 'flex', alignItems: 'center' }}>…</span>
          : <button key={p} onClick={() => onPage(p)} style={btnStyle(p === currentPage)}>{p}</button>
      )}

      <button
        onClick={() => onPage(Math.min(totalPages, currentPage + 1))}
        disabled={currentPage === totalPages}
        style={{ ...btnStyle(false), width: 'auto', padding: '0 0.9rem', opacity: currentPage === totalPages ? 0.4 : 1 }}
      >
        <ChevronRight size={14} />
      </button>
    </div>
  );
}

const STATUS_ICONS: Record<string, { color: string; bg: string; Icon: LucideIcon }> = {
  confirmed:         { color: '#10b981', bg: 'rgba(16,185,129,0.08)',  Icon: CheckCircle },
  pending:           { color: '#C9A227', bg: 'rgba(201,162,39,0.08)', Icon: Clock },
  cancelled:         { color: '#ef4444', bg: 'rgba(239,68,68,0.08)',  Icon: AlertCircle },
  refund_requested:  { color: '#C9A227', bg: 'rgba(201,162,39,0.08)', Icon: Clock },
};

interface Booking {
  id: string;
  itemType: string;
  itemName: string;
  startDate: string;
  totalPrice: number;
  currency: string;
  status: string;
  paymentStatus?: string;
}

type LoadState = 'loading' | 'ready' | 'signIn' | 'error';

export default function BookingsPage() {
  const params  = useParams();
  const locale  = (params?.locale as string) || 'en';
  const tr      = t(locale);
  const bk      = tr.pages.bookings;
  const acct    = tr.account;

  const [bookings,    setBookings]    = useState<Booking[]>([]);
  const [state,       setState]       = useState<LoadState>('loading');
  const [page,        setPage]        = useState(1);
  const [totalPages,  setTotalPages]  = useState(1);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [cancelError,  setCancelError]  = useState('');

  const statusLabels: Record<string, string> = {
    confirmed:        acct.statusConfirmed,
    pending:          acct.statusPending,
    cancelled:        acct.statusCancelled,
    refund_requested: acct.statusRefundRequested,
  };

  const typeLabels: Record<string, string> = {
    hotel: acct.typeHotel,
    attraction: acct.typeAttraction,
    restaurant: acct.typeRestaurant,
  };

  const load = useCallback(async () => {
    setState('loading');
    try {
      const res = await fetch(`/api/bookings?page=${page}&limit=10`);
      if (res.status === 401) {
        setBookings([]);
        setState('signIn');
        return;
      }
      if (!res.ok) {
        setBookings([]);
        setState('error');
        return;
      }
      const data = await res.json();
      setBookings(Array.isArray(data?.bookings) ? data.bookings : []);
      setTotalPages(data?.pagination?.totalPages || 1);
      setState('ready');
    } catch {
      setBookings([]);
      setState('error');
    }
  }, [page]);

  useEffect(() => { void load(); }, [load]);

  const cancelBooking = async (bookingId: string) => {
    setCancelError('');
    setCancellingId(bookingId);
    try {
      const res = await fetch('/api/bookings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bookingId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || bk.cancelError);
      }
      // The server decides which actually happened: an unpaid pending
      // booking is cancelled outright; a paid one becomes a tracked
      // refund_requested — either way, data.status says which.
      setBookings(prev => prev.map(b => (b.id === bookingId ? { ...b, status: data?.status || 'cancelled' } : b)));
    } catch (err) {
      setCancelError(err instanceof Error && err.message ? err.message : bk.cancelFailed);
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <div style={{ minHeight: '100vh', background: 'var(--vg-bg)', paddingTop: '60px' }}>

      {/* Header */}
      <div style={{
        background: 'var(--vg-bg-surface)', borderBottom: '1px solid var(--vg-border)',
        padding: `clamp(2.5rem,5vw,4rem) ${VG.section.x}`,
        position: 'relative', overflow: 'hidden',
      }}>
        <div style={{ position: 'absolute', top: 0, right: 0, width: '30%', height: '100%', background: 'radial-gradient(ellipse at right, rgba(201,162,39,0.05) 0%, transparent 70%)', pointerEvents: 'none' }} />
        <div className="vg-overline" style={{ marginBottom: '1rem' }}>{bk.overline}</div>
        <h1 className="vg-display" style={{ fontSize: 'clamp(2rem,5vw,3.5rem)' }}>
          <AccentTitle text={bk.title} em={bk.titleEm} />
        </h1>
      </div>

      <div style={{ padding: `clamp(2rem,5vw,4rem) ${VG.section.x}`, maxWidth: '900px', margin: '0 auto' }}>
        {state === 'loading' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1px', background: 'var(--vg-border)' }}>
            {Array.from({ length: 5 }).map((_, i) => <SkeletonRow key={i} />)}
          </div>
        ) : state === 'signIn' ? (
          <SignInRequired
            locale={locale}
            nextPath="bookings"
            title={acct.signInTitle}
            desc={acct.signInDesc}
            cta={acct.signInCta}
          />
        ) : state === 'error' ? (
          <LoadError
            title={acct.loadErrorTitle}
            desc={acct.loadErrorDesc}
            retryLabel={acct.retry}
            onRetry={() => { void load(); }}
          />
        ) : bookings.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '6rem 2rem' }}>
            <div style={{ width: '60px', height: '60px', border: '1px solid var(--vg-border)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1.5rem', color: 'var(--vg-text-3)' }}>
              <Calendar size={24} />
            </div>
            <div style={{ fontFamily: 'var(--font-cormorant)', fontSize: '2.5rem', fontWeight: 300, color: 'var(--vg-text-3)', marginBottom: '0.8rem' }}>{bk.empty}</div>
            <p style={{ fontFamily: 'var(--font-dm-sans)', fontSize: VG.font.small, color: 'var(--vg-text-3)', marginBottom: '1rem', lineHeight: 1.7 }}>
              {bk.emptyDesc}
            </p>
            <p style={{ fontFamily: 'var(--font-dm-sans)', fontSize: VG.font.small, color: 'var(--vg-text-3)', marginBottom: '2rem' }}>
              {bk.emptyHint}
            </p>
            <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
              <Link href={`/${locale}/hotels`} className="vg-btn-primary" style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
                {acct.exploreHotels} <ArrowRight size={13} />
              </Link>
              <Link href={`/${locale}/attractions`} className="vg-btn-outline" style={{ textDecoration: 'none' }}>
                {bk.exploreAttractions}
              </Link>
            </div>
          </div>
        ) : (
          <>
            {cancelError && (
              <div style={{
                background: 'rgba(239,68,68,0.06)', border: '1px solid rgba(239,68,68,0.25)',
                padding: '0.75rem 1rem', marginBottom: '1.2rem',
                fontFamily: 'var(--font-dm-sans)', fontSize: '0.8rem', color: '#ef4444',
              }} role="alert">
                {cancelError}
              </div>
            )}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1px', background: 'var(--vg-border)', marginBottom: '2rem' }}>
              {bookings.map(b => {
                const cfg = STATUS_ICONS[b.status] || STATUS_ICONS.pending;
                const { Icon } = cfg;
                return (
                  <div key={b.id} style={{
                    background: 'var(--vg-bg-card)',
                    padding: '1.5rem clamp(1rem,3vw,1.8rem)',
                    display: 'grid', gridTemplateColumns: 'auto 1fr auto',
                    gap: '1.2rem', alignItems: 'center',
                    transition: VG.transition.color,
                  }}
                    onMouseEnter={e => (e.currentTarget as HTMLElement).style.background = 'var(--vg-gold-dim2)'}
                    onMouseLeave={e => (e.currentTarget as HTMLElement).style.background = 'var(--vg-bg-card)'}
                  >
                    <div style={{ width: '42px', height: '42px', background: cfg.bg, border: `1px solid ${cfg.color}33`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <Icon size={17} style={{ color: cfg.color }} />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontFamily: 'var(--font-cormorant)', fontSize: '1.2rem', fontWeight: 300, color: 'var(--vg-text)', marginBottom: '0.3rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {b.itemName}
                      </div>
                      <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
                        <span style={{ fontFamily: 'var(--font-space-mono)', fontSize: VG.font.micro, letterSpacing: VG.tracking.tight, textTransform: 'uppercase', color: 'var(--vg-text-3)' }}>
                          {formatShortDate(b.startDate, locale)}
                        </span>
                        <span style={{ fontFamily: 'var(--font-space-mono)', fontSize: VG.font.micro, letterSpacing: VG.tracking.tight, textTransform: 'uppercase', color: cfg.color }}>
                          {statusLabels[b.status] || b.status}
                        </span>
                      </div>
                    </div>
                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <div className="vg-stat-num" style={{ fontSize: '1.1rem' }}>{formatCurrency(b.totalPrice, b.currency)}</div>
                      {b.itemType && (
                        <div style={{ fontFamily: 'var(--font-space-mono)', fontSize: VG.font.micro, letterSpacing: VG.tracking.tight, textTransform: 'uppercase', color: 'var(--vg-text-3)', marginTop: '0.2rem' }}>
                          {typeLabels[b.itemType] || b.itemType}
                        </div>
                      )}
                      {b.status === 'pending' && (
                        <button
                          onClick={() => cancelBooking(b.id)}
                          disabled={cancellingId === b.id}
                          style={{
                            marginTop: '0.6rem', background: 'none', border: '1px solid var(--vg-border)',
                            padding: '0.35rem 0.7rem', cursor: cancellingId === b.id ? 'not-allowed' : 'pointer',
                            fontFamily: 'var(--font-space-mono)', fontSize: VG.font.micro,
                            letterSpacing: VG.tracking.tight, textTransform: 'uppercase',
                            color: '#ef4444', opacity: cancellingId === b.id ? 0.5 : 1,
                          }}
                        >
                          {cancellingId === b.id ? bk.cancelling : bk.cancel}
                        </button>
                      )}
                      {/* Paid booking, not started yet: server tracks this as a
                          refund request and emails the admin to process it
                          manually — there is no automated Pi refund. */}
                      {b.status === 'confirmed' && new Date(b.startDate) > new Date() && (
                        <button
                          onClick={() => {
                            if (window.confirm(bk.refundConfirm)) {
                              cancelBooking(b.id);
                            }
                          }}
                          disabled={cancellingId === b.id}
                          style={{
                            marginTop: '0.6rem', background: 'none', border: '1px solid var(--vg-border)',
                            padding: '0.35rem 0.7rem', cursor: cancellingId === b.id ? 'not-allowed' : 'pointer',
                            fontFamily: 'var(--font-space-mono)', fontSize: VG.font.micro,
                            letterSpacing: VG.tracking.tight, textTransform: 'uppercase',
                            color: 'var(--vg-gold)', opacity: cancellingId === b.id ? 0.5 : 1,
                          }}
                        >
                          {cancellingId === b.id ? bk.requesting : bk.requestRefund}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <PaginationBar
              currentPage={page}
              totalPages={totalPages}
              onPage={p => { setPage(p); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
            />
          </>
        )}
      </div>
    </div>
  );
}
