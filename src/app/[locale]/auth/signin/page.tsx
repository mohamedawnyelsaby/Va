'use client';
import { usePi } from '@/components/providers/pi-provider';
import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import { signIn } from 'next-auth/react';
import { useTranslations } from '@/lib/i18n/translations';
import {
  PiSignInError, readPiSignInFailure, sdkNotLoadedReason, type PiSignInFailure,
} from '@/lib/pi-network/sign-in-failure';
import Link from 'next/link';

// A request that never answers must become a visible error, not an endless
// "Connecting...". The calling stage sets the appropriate safe reason.
function withTimeout<T>(promise: Promise<T>, ms: number, reason: PiSignInFailure): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new PiSignInError(reason)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

export default function SignInPage() {
  const params = useParams();
  const locale = (params?.locale as string) || 'en';
  const isAr = locale === 'ar';
  const copy = useTranslations(locale).piSignIn;
  const { isAvailable, authenticate, sdkStatus } = usePi();
  // The SDK script arrives late on a slow connection (see pi-provider.tsx).
  // While it is still loading, "open this app in Pi Browser" is not true: the
  // user is already in Pi Browser. Wait instead of guessing.
  const isSdkInitializing = sdkStatus === 'initializing';
  const [isPiLoading, setIsPiLoading] = useState(false);
  const [piStep, setPiStep] = useState('');
  const [failure, setFailure] = useState<PiSignInFailure | null>(null);
  const sdkFailure = sdkStatus === 'error' ? 'PiSdkInitFailed'
    : sdkStatus === 'unavailable' ? sdkNotLoadedReason() : null;
  const visibleFailure = sdkFailure ?? failure;
  const [mounted, setMounted] = useState(false);

  useEffect(() => { setMounted(true); }, []);

  const handlePiNetworkLogin = async () => {
    if (isSdkInitializing || isPiLoading) {return;}
    if (!isAvailable) {
      // The SDK has finished its load attempt. A full reload can retry it.
      window.location.reload();
      return;
    }
    setFailure(null);
    let step = 'Pi SDK authenticate';
    try {
      setIsPiLoading(true);
      setPiStep('1/2');
      const piUser = await withTimeout(authenticate(['username', 'payments', 'wallet_address']), 40_000, 'PiTimedOut');
      // Session is created only through the 'pi-network' provider, which
      // re-verifies the access token with Pi's servers.
      step = 'creating session';
      setPiStep('2/2');
      const result = await withTimeout(
        signIn('pi-network', {
          accessToken: piUser.accessToken,
          uid: piUser.uid,
          username: piUser.username,
          redirect: false,
        }),
        20_000,
        'PiServerError'
      );
      // NextAuth v4 exposes HTTP success and callback errors independently.
      if (!result?.ok || result.error) {
        throw new PiSignInError(readPiSignInFailure(result?.error));
      }

      // signIn() can report ok while the browser refused to keep the session
      // cookie (embedded / third-party context). Check before navigating,
      // otherwise the protected page bounces straight back to sign-in.
      step = 'checking session';
      const check = await withTimeout(
        fetch('/api/auth/session', { cache: 'no-store' }).then((r) => {
          if (!r.ok) {throw new PiSignInError('PiServerError');}
          return r.json();
        }),
        10_000,
        'PiServerError'
      );
      if (!check?.user) {
        throw new PiSignInError('PiSessionMissing');
      }
      // Hard navigation so the very first request already carries the cookie.
      window.location.assign(`/${locale}/dashboard`);
    } catch (err) {
      const reason = err instanceof PiSignInError ? err.code : 'PiServerError';
      console.error(`[pi-login] ${step}: ${reason}`);
      setFailure(reason);
    } finally {
      setIsPiLoading(false);
      setPiStep('');
    }
  };

  if (!mounted) {return null;}

  return (
    <div style={{
      minHeight: '100vh',
      background: 'var(--vg-bg)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '5rem 1.5rem 2rem',
      position: 'relative',
      overflow: 'hidden',
    }}>
      {/* Background grain + glow */}
      <div style={{
        position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 0,
        background: 'radial-gradient(ellipse 60% 50% at 50% 30%, rgba(201,162,39,0.06) 0%, transparent 70%)',
      }} />

      {/* Decorative lines */}
      <div style={{
        position: 'absolute', top: '10%', left: 0, width: '100%', height: '1px',
        background: 'linear-gradient(to right, transparent, var(--vg-gold-border), transparent)',
        opacity: 0.4,
      }} />
      <div style={{
        position: 'absolute', bottom: '10%', left: 0, width: '100%', height: '1px',
        background: 'linear-gradient(to right, transparent, var(--vg-gold-border), transparent)',
        opacity: 0.4,
      }} />

      <div style={{ position: 'relative', zIndex: 1, width: '100%', maxWidth: '420px' }}>

        {/* Logo */}
        <div style={{ textAlign: 'center', marginBottom: '2.5rem' }}>
          <Link href={`/${locale}`} style={{ textDecoration: 'none' }}>
            <div style={{
              fontFamily: 'var(--font-cormorant)', fontSize: '2rem',
              fontWeight: 300, color: 'var(--vg-text)',
            }}>
              Va<em style={{ color: 'var(--vg-gold)', fontStyle: 'italic' }}> Travel</em>
            </div>
          </Link>
          <div style={{
            fontFamily: 'var(--font-space-mono)', fontSize: '0.62rem',
            letterSpacing: '0.3em', textTransform: 'uppercase',
            color: 'var(--vg-text-3)', marginTop: '0.5rem',
          }}>
            {isAr ? 'أهلاً بعودتك' : 'Welcome Back'}
          </div>
        </div>

        {/* Card */}
        <div style={{
          background: 'var(--vg-bg-card)',
          border: '1px solid var(--vg-border)',
          padding: '2.5rem',
        }}>

          {/* Gold top accent */}
          <div style={{
            height: '1px',
            background: 'linear-gradient(to right, transparent, var(--vg-gold), transparent)',
            marginBottom: '2rem',
            opacity: 0.6,
          }} />

          {/* Pi Network (the only sign-in method) */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {visibleFailure && (
              <p role="alert" style={{
                margin: 0, fontSize: '0.85rem', lineHeight: 1.6, color: 'var(--red)',
              }}>
                {copy.failure[visibleFailure]}
              </p>
            )}
            <button
              type="button"
              onClick={handlePiNetworkLogin}
              disabled={isPiLoading || isSdkInitializing}
              style={{
                width: '100%', padding: '0.85rem 1rem',
                background: isPiLoading ? 'var(--vg-gold-dim)' : 'var(--vg-gold-dim)',
                border: '1px solid var(--vg-gold-border)',
                cursor: isPiLoading || isSdkInitializing ? 'not-allowed' : 'pointer',
                color: 'var(--vg-gold)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.75rem',
                fontFamily: 'var(--font-dm-sans)', fontSize: '0.83rem',
                transition: 'background 0.2s',
              }}
              onMouseEnter={e => { if (!isPiLoading && !isSdkInitializing) {(e.currentTarget as HTMLButtonElement).style.background = 'rgba(201,162,39,0.2)';} }}
              onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.background = 'var(--vg-gold-dim)'; }}
            >
              <span style={{ fontSize: '1rem', lineHeight: 1 }}>π</span>
              {isPiLoading
                ? (isAr ? `جارٍ الاتصال… ${piStep}` : `Connecting... ${piStep}`)
                : isSdkInitializing
                  ? (isAr ? 'جارٍ الاتصال بشبكة Pi…' : 'Connecting to Pi Network...')
                  : visibleFailure ? copy.retry : (isAr ? 'تابع باستخدام شبكة Pi' : 'Continue with Pi Network')}
            </button>
          </div>

          {/* Bottom accent */}
          <div style={{
            height: '1px',
            background: 'linear-gradient(to right, transparent, var(--vg-gold), transparent)',
            marginTop: '2rem', opacity: 0.6,
          }} />
        </div>

      </div>
    </div>
  );
}
