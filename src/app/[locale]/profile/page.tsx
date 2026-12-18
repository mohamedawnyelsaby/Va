'use client';
// PATH: src/app/[locale]/profile/page.tsx
//
// This page used to show every signed-in user a "✦ Gold Member" badge with
// "0 points" and a 0% progress bar. There is no loyalty table in
// prisma/schema.prisma and no code that awards points, so the badge and the
// number were invented. They are gone: the page now shows only what the
// account actually knows (name, email, the menu).

import Link from 'next/link';
import { use } from 'react';
import { CalendarDays, CreditCard, Heart, User } from 'lucide-react';
import { useSession, signOut } from 'next-auth/react';
import { clearSessionToken } from '@/lib/auth/session-token-client';
import styles from './page.module.css';
import { t } from '@/lib/i18n/translations';

interface Props {
  params: Promise<{ locale: string }>;
}

const isAr = (locale: string) => locale === 'ar';

export default function ProfilePage({ params }: Props) {
  const { locale } = use(params);
  const ar = isAr(locale);
  const tr = t(locale);
  const p = tr.profile;
  const { data: session, status } = useSession();
  const authenticated = status === 'authenticated' && !!session?.user;

  // Sign-out covers both transports, and a browser can hold both at once: the
  // NextAuth cookie, and the header token a browser that never kept that cookie
  // (third-party cookie blocking) carries instead. signOut() ends the cookie
  // session; dropping the token ends the header one. Doing only the first
  // leaves the token usable, and doing only the second leaves the cookie alive
  // for its 30-day maxAge.
  const handleSignOut = async () => {
    clearSessionToken();
    await signOut({ callbackUrl: `/${locale}` });
  };

  // The Settings entry is hidden on purpose: /settings is still a "coming soon"
  // placeholder, and a production menu should not lead to an unfinished page.
  // Re-add { Icon: Settings, label: p.menuSettings, href: ... } when it ships.
  const menu = [
    { Icon: CalendarDays, label: p.menuBookings, href: `/${locale}/bookings` },
    { Icon: CreditCard, label: p.menuPayments, href: `/${locale}/wallet` },
    { Icon: Heart, label: p.menuSaved, href: `/${locale}/favorites` },
  ];

  return (
    <main className={styles.main} dir={ar ? 'rtl' : 'ltr'}>
      <div className={styles.sh}>
        <div className={styles.st}>
          <User size={18} aria-hidden style={{ marginInlineEnd: 8, verticalAlign: '-3px' }} />
          {p.title}
        </div>
      </div>

      <div className="prof-card">
        <div className="prof-ava"><User size={34} strokeWidth={1.5} aria-hidden /></div>
        <div style={{ fontFamily: 'var(--font-serif)', fontSize: '1.15rem', fontWeight: 700 }}>
          {authenticated ? (session?.user?.name || session?.user?.email) : p.guestName}
        </div>
        <div style={{ fontSize: '.78rem', color: 'var(--tm)', marginTop: 2 }}>
          {authenticated ? p.welcomeBack : p.signInPrompt}
        </div>
        {authenticated ? (
          <button
            className="sbtn"
            style={{ marginTop: 14, padding: 12 }}
            onClick={handleSignOut}
          >
            <span className="sbtn-txt">{p.signOut}</span>
          </button>
        ) : (
          <Link href={`/${locale}/auth/signin`} style={{ textDecoration: 'none' }}>
            <button className="sbtn" style={{ marginTop: 14, padding: 12, width: '100%' }}>
              <span className="sbtn-txt">{p.signInRegister}</span>
            </button>
          </Link>
        )}
      </div>

      <div className="menu-card">
        {menu.map(m => (
          <Link key={m.href} href={m.href} className="mitem" style={{ textDecoration: 'none', color: 'inherit' }}>
            <div className="mico"><m.Icon size={20} strokeWidth={1.8} aria-hidden /></div>
            <div style={{ flex: 1, fontSize: '.83rem', fontWeight: 600 }}>{m.label}</div>
            <span style={{ color: 'var(--tm)' }}>›</span>
          </Link>
        ))}
      </div>
    </main>
  );
}
