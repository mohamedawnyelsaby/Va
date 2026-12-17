// PATH: src/app/[locale]/dashboard/page.tsx
'use client';
import { useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';
import { Calendar, MapPin, Star, Heart, Clock, CheckCircle, AlertCircle, ArrowRight, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { formatCurrency } from '@/lib/utils';
import { formatShortDate } from '@/lib/i18n/formatters';
import { t } from '@/lib/i18n/translations';
import { VG, monoLabel } from '@/lib/tokens';
import { LoadError, SignInRequired } from '@/components/account/AccountStates';

function StatCard({ num, label, icon: Icon, accent = false }: { num: number | string, label: string, icon: LucideIcon, accent?: boolean }) {
  return (
    <div style={{
      background: accent ? 'var(--vg-gold-dim)' : 'var(--vg-bg-card)',
      border: `1px solid ${accent ? 'var(--vg-gold-border)' : 'var(--vg-border)'}`,
      padding: '1.5rem',
      transition: VG.transition.normal,
    }}
      onMouseEnter={e => (e.currentTarget as HTMLElement).style.transform = 'translateY(-2px)'}
      onMouseLeave={e => (e.currentTarget as HTMLElement).style.transform = 'translateY(0)'}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
        <span style={{ ...monoLabel, fontSize: VG.font.micro }}>{label}</span>
        <div style={{ width: '32px', height: '32px', border: '1px solid var(--vg-border)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: accent ? 'var(--vg-gold)' : 'var(--vg-text-3)' }}>
          <Icon size={13} />
        </div>
      </div>
      <div className="vg-stat-num" style={{ fontSize: '2.2rem' }}>{num}</div>
    </div>
  );
}

function EmptyBookings({ locale, title, desc, cta }: { locale: string; title: string; desc: string; cta: string }) {
  return (
    <div style={{ textAlign: 'center', padding: '3rem 1.5rem' }}>
      <div style={{ width: '52px', height: '52px', border: '1px solid var(--vg-border)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1.2rem', color: 'var(--vg-text-3)' }}>
        <Calendar size={22} />
      </div>
      <div style={{ fontFamily: 'var(--font-cormorant)', fontSize: '1.8rem', fontWeight: 300, color: 'var(--vg-text-3)', marginBottom: '0.6rem' }}>{title}</div>
      <p style={{ fontFamily: 'var(--font-dm-sans)', fontSize: VG.font.small, color: 'var(--vg-text-3)', marginBottom: '1.5rem', lineHeight: 1.7 }}>
        {desc}
      </p>
      <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
        <Link href={`/${locale}/hotels`} className="vg-btn-primary" style={{ textDecoration: 'none' }}>
          {cta}
        </Link>
      </div>
    </div>
  );
}

interface DashboardBooking {
  id: string;
  itemName: string;
  startDate: string;
  totalPrice: number;
  currency: string;
  status: string;
}

interface DashboardUser {
  name?: string | null;
  email?: string | null;
  piBalance?: number;
  _count?: { bookings: number; reviews: number; favorites: number };
}

// 'signIn' is not a fetch failure: it means there is no session to show a
// dashboard for, either because the visitor is signed out or because the API
// answered 401. Those two used to look identical to a signed-out visitor:
// "Welcome, Traveler" over three zeroed cards.
type LoadState = 'loading' | 'ready' | 'signIn' | 'error';

export default function DashboardPage() {
  const { data: session, status } = useSession();
  const params = useParams();
  const locale = (params?.locale as string) || 'en';
  const tr = t(locale);
  const d = tr.pages.dashboard;
  const acct = tr.account;

  const [userData, setUserData] = useState<DashboardUser | null>(null);
  const [recentBookings, setRecentBookings] = useState<DashboardBooking[]>([]);
  const [state, setState] = useState<LoadState>('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (status === 'loading') {return;}
    if (status !== 'authenticated') {
      setState('signIn');
      return;
    }
    let cancelled = false;
    const load = async () => {
      setState('loading');
      try {
        const [userRes, bookingsRes] = await Promise.all([
          fetch('/api/user'),
          fetch('/api/bookings?limit=5'),
        ]);
        if (userRes.status === 401 || bookingsRes.status === 401) {
          if (!cancelled) {setState('signIn');}
          return;
        }
        if (!userRes.ok || !bookingsRes.ok) {
          if (!cancelled) {setState('error');}
          return;
        }
        const [user, bookingsData] = await Promise.all([userRes.json(), bookingsRes.json()]);
        if (cancelled) {return;}
        setUserData(user);
        setRecentBookings(Array.isArray(bookingsData?.bookings) ? bookingsData.bookings : []);
        setState('ready');
      } catch {
        if (!cancelled) {setState('error');}
      }
    };
    void load();
    return () => { cancelled = true; };
  }, [status, attempt]);

  const pageShell = (body: React.ReactNode, header: React.ReactNode) => (
    <div style={{ minHeight: '100vh', background: 'var(--vg-bg)', paddingTop: '60px' }}>
      {header}
      <div style={{ padding: `2.5rem ${VG.section.x}`, maxWidth: '1400px', margin: '0 auto' }}>{body}</div>
    </div>
  );

  const header = (greeting: React.ReactNode, initial?: string) => (
    <div style={{
      background: 'var(--vg-bg-surface)',
      borderBottom: '1px solid var(--vg-border)',
      padding: `clamp(2.5rem,5vw,4rem) ${VG.section.x}`,
      position: 'relative', overflow: 'hidden',
    }}>
      <div style={{ position: 'absolute', top: 0, right: 0, width: '30%', height: '100%', background: 'radial-gradient(ellipse at right, rgba(201,162,39,0.05) 0%, transparent 70%)', pointerEvents: 'none' }} />
      <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem', flexWrap: 'wrap' }}>
        {initial && (
          <div style={{
            width: '60px', height: '60px',
            background: 'var(--vg-gold-dim)', border: '1px solid var(--vg-gold-border)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontFamily: 'var(--font-cormorant)', fontSize: '1.8rem', fontWeight: 300, color: 'var(--vg-gold)',
          }}>
            {initial}
          </div>
        )}
        <div>
          <div className="vg-overline" style={{ marginBottom: '0.4rem' }}>{d.overline}</div>
          <h1 className="vg-display" style={{ fontSize: 'clamp(1.8rem,4vw,3rem)' }}>{greeting}</h1>
        </div>
      </div>
    </div>
  );

  if (state === 'signIn') {
    return pageShell(
      <SignInRequired
        locale={locale}
        nextPath="dashboard"
        title={acct.signInTitle}
        desc={acct.signInDesc}
        cta={acct.signInCta}
      />,
      header(d.title),
    );
  }

  if (state === 'loading') {
    return (
      <div style={{ minHeight: '100vh', background: 'var(--vg-bg)', display: 'flex', alignItems: 'center', justifyContent: 'center', paddingTop: '60px' }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ width: '40px', height: '40px', border: '1px solid var(--vg-gold-border)', borderTop: '1px solid var(--vg-gold)', borderRadius: '50%', animation: 'spin 1s linear infinite', margin: '0 auto 1rem' }} />
          <div style={{ fontFamily: 'var(--font-space-mono)', fontSize: VG.font.micro, letterSpacing: VG.tracking.wide, color: 'var(--vg-text-3)', textTransform: 'uppercase' }}>{d.loading}</div>
        </div>
        <style>{'@keyframes spin{to{transform:rotate(360deg)}}'}</style>
      </div>
    );
  }

  if (state === 'error') {
    return pageShell(
      <LoadError
        title={acct.loadErrorTitle}
        desc={acct.loadErrorDesc}
        retryLabel={acct.retry}
        onRetry={() => setAttempt(n => n + 1)}
      />,
      header(d.title),
    );
  }

  const name = userData?.name?.trim() || session?.user?.name?.trim() || userData?.email?.trim() || session?.user?.email?.trim() || '';
  const initial = name ? name.charAt(0).toUpperCase() : undefined;
  const counts = userData?._count;

  const QUICK_LINKS = [
    { href: `/${locale}/hotels`,   label: d.findHotels, icon: MapPin },
    { href: `/${locale}/bookings`, label: d.myBookings, icon: Calendar },
  ];

  const statusLabels: Record<string, string> = {
    confirmed: acct.statusConfirmed,
    pending: acct.statusPending,
    cancelled: acct.statusCancelled,
    refund_requested: acct.statusRefundRequested,
  };

  const statusConfig: Record<string, { color: string; icon: LucideIcon }> = {
    confirmed: { color: '#10b981', icon: CheckCircle },
    pending:   { color: 'var(--vg-gold)', icon: Clock },
    cancelled: { color: '#ef4444', icon: AlertCircle },
  };

  // The locale's own template decides where the name sits (Arabic puts it in
  // the middle of the sentence), so the accent is applied around {name}.
  const greeting = name && d.welcomeTemplate.includes('{name}')
    ? (() => {
        const [before, after = ''] = d.welcomeTemplate.split('{name}');
        return <>{before}<em className="vg-italic">{name}</em>{after}</>;
      })()
    : name || d.title;

  return pageShell(
    <>
      {/* Stats */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1px', background: 'var(--vg-border)', marginBottom: '2.5rem' }}>
        <StatCard num={counts?.bookings ?? acct.unknown}  label={d.statBookings}  icon={Calendar} />
        <StatCard num={counts?.reviews ?? acct.unknown}   label={d.statReviews}   icon={Star} />
        <StatCard num={counts?.favorites ?? acct.unknown} label={d.statFavorites} icon={Heart} />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 280px', gap: '1px', background: 'var(--vg-border)' }}
        className="dash-grid">
        <style>{'@media(max-width:800px){.dash-grid{grid-template-columns:1fr!important}}'}</style>

        {/* Recent Bookings */}
        <div style={{ background: 'var(--vg-bg-card)', padding: '2rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
            <div className="vg-overline">{d.recentBookings}</div>
            <Link href={`/${locale}/bookings`} style={{
              display: 'flex', alignItems: 'center', gap: '0.3rem',
              textDecoration: 'none', fontFamily: 'var(--font-space-mono)',
              fontSize: VG.font.micro, letterSpacing: VG.tracking.tight,
              textTransform: 'uppercase', color: 'var(--vg-gold)',
            }}>
              {tr.common.viewAll} <ArrowRight size={11} />
            </Link>
          </div>

          {recentBookings.length === 0 ? (
            <EmptyBookings locale={locale} title={d.emptyTitle} desc={d.emptyDesc} cta={acct.exploreHotels} />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1px', background: 'var(--vg-border)' }}>
              {recentBookings.map((booking) => {
                const cfg = statusConfig[booking.status] || statusConfig.pending;
                const StatusIcon = cfg.icon;
                return (
                  <div key={booking.id} style={{
                    background: 'var(--vg-bg-surface)', padding: '1rem 1.2rem',
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    transition: VG.transition.color,
                  }}
                    onMouseEnter={e => (e.currentTarget as HTMLElement).style.background = 'var(--vg-gold-dim2)'}
                    onMouseLeave={e => (e.currentTarget as HTMLElement).style.background = 'var(--vg-bg-surface)'}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                      <div style={{ width: '34px', height: '34px', display: 'flex', alignItems: 'center', justifyContent: 'center', border: `1px solid ${cfg.color}22`, background: `${cfg.color}11` }}>
                        <StatusIcon size={14} style={{ color: cfg.color }} />
                      </div>
                      <div>
                        <div style={{ fontFamily: 'var(--font-dm-sans)', fontSize: VG.font.body, color: 'var(--vg-text)', marginBottom: '0.2rem' }}>{booking.itemName}</div>
                        <div style={{ fontFamily: 'var(--font-space-mono)', fontSize: VG.font.micro, letterSpacing: VG.tracking.tight, color: 'var(--vg-text-3)' }}>
                          {formatShortDate(booking.startDate, locale)}
                        </div>
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontFamily: 'var(--font-space-mono)', fontSize: VG.font.tiny, color: 'var(--vg-gold)' }}>
                        {formatCurrency(booking.totalPrice, booking.currency)}
                      </div>
                      <div style={{ fontFamily: 'var(--font-space-mono)', fontSize: VG.font.micro, letterSpacing: VG.tracking.tight, textTransform: 'uppercase', color: cfg.color, marginTop: '0.2rem' }}>
                        {statusLabels[booking.status] || booking.status}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Quick Actions */}
        <div style={{ background: 'var(--vg-bg-card)', padding: '2rem' }}>
          <div className="vg-overline" style={{ marginBottom: '1.5rem' }}>{d.quickActions}</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1px', background: 'var(--vg-border)', marginBottom: '1.5rem' }}>
            {QUICK_LINKS.map(({ href, label, icon: Icon }) => (
              <Link key={href} href={href} style={{ textDecoration: 'none' }}>
                <div className="vg-pi-step"
                  onMouseEnter={e => (e.currentTarget as HTMLElement).style.background = 'var(--vg-gold-dim2)'}
                  onMouseLeave={e => (e.currentTarget as HTMLElement).style.background = 'var(--vg-bg-card)'}
                >
                  <div className="vg-feat-icon" style={{ minWidth: '32px', width: '32px', height: '32px' }}>
                    <Icon size={12} />
                  </div>
                  <span style={{ fontFamily: 'var(--font-dm-sans)', fontSize: VG.font.body, color: 'var(--vg-text-2)' }}>{label}</span>
                  <ArrowRight size={12} style={{ marginLeft: 'auto', color: 'var(--vg-text-3)' }} />
                </div>
              </Link>
            ))}
          </div>

          {/* Testnet-only: link to the A2U test page (hidden on mainnet) */}
          {process.env.NEXT_PUBLIC_PI_SANDBOX === 'true' && (
            <Link
              href={`/${locale}/dev/a2u-test`}
              className="vg-btn-outline"
              style={{ textDecoration: 'none', display: 'flex', justifyContent: 'center', marginBottom: '1.5rem' }}
            >
              {d.testnetLink}
            </Link>
          )}
        </div>
      </div>
    </>,
    header(greeting, initial),
  );
}
