'use client';
// PATH: src/components/account/AccountStates.tsx
//
// The three states the account pages (dashboard, bookings, profile, wallet)
// share, so a visitor is never told "no bookings yet" when what actually
// happened is "you are not signed in":
//
//   SignInRequired – the page needs a session and there is none (or the API
//                    answered 401). It says so and links to sign-in.
//   LoadError      – the request failed. It says nothing was changed and
//                    offers a retry instead of an empty state.
//   AccentTitle    – a heading whose accent word comes from the locale's own
//                    copy, so the italic part is translated too.

import Link from 'next/link';
import { AlertTriangle, LogIn } from 'lucide-react';
import { VG } from '@/lib/tokens';

export function AccentTitle({ text, em }: { text: string; em: string }) {
  if (!em || !text.includes(em)) {return <>{text}</>;}
  const [before, ...after] = text.split(em);
  return (
    <>
      {before}
      <em className="vg-italic">{em}</em>
      {after.join(em)}
    </>
  );
}

const cardStyle: React.CSSProperties = {
  maxWidth: '460px',
  margin: '0 auto',
  background: 'var(--vg-bg-card)',
  border: '1px solid var(--vg-gold-border)',
  padding: '2.5rem 2rem',
  textAlign: 'center',
};

const iconStyle: React.CSSProperties = {
  width: '52px',
  height: '52px',
  border: '1px solid var(--vg-border)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  margin: '0 auto 1.2rem',
  color: 'var(--vg-gold)',
};

const titleStyle: React.CSSProperties = {
  fontFamily: 'var(--font-cormorant)',
  fontSize: '1.7rem',
  fontWeight: 300,
  color: 'var(--vg-text)',
  marginBottom: '0.7rem',
};

const descStyle: React.CSSProperties = {
  fontFamily: 'var(--font-dm-sans)',
  fontSize: VG.font.small,
  color: 'var(--vg-text-2)',
  lineHeight: 1.7,
  marginBottom: '1.6rem',
};

export function SignInRequired({
  locale,
  nextPath,
  title,
  desc,
  cta,
}: {
  locale: string;
  /** Where to come back to after signing in, e.g. "bookings". */
  nextPath: string;
  title: string;
  desc: string;
  cta: string;
}) {
  const callbackUrl = encodeURIComponent(`/${locale}/${nextPath}`);
  return (
    <div style={cardStyle}>
      <div style={iconStyle}>
        <LogIn size={22} />
      </div>
      <div style={titleStyle}>{title}</div>
      <p style={descStyle}>{desc}</p>
      <Link
        href={`/${locale}/auth/signin?callbackUrl=${callbackUrl}`}
        className="vg-btn-primary"
        style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}
      >
        {cta}
      </Link>
    </div>
  );
}

export function LoadError({
  title,
  desc,
  retryLabel,
  onRetry,
}: {
  title: string;
  desc: string;
  retryLabel: string;
  onRetry: () => void;
}) {
  return (
    <div style={{ ...cardStyle, border: '1px solid var(--vg-border)' }} role="alert">
      <div style={{ ...iconStyle, color: 'var(--red)' }}>
        <AlertTriangle size={22} />
      </div>
      <div style={titleStyle}>{title}</div>
      <p style={descStyle}>{desc}</p>
      <button type="button" onClick={onRetry} className="vg-btn-outline" style={{ cursor: 'pointer' }}>
        {retryLabel}
      </button>
    </div>
  );
}
