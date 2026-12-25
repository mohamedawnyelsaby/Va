'use client';
import { usePi } from '@/components/providers/pi-provider';
import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { getSession, signIn } from 'next-auth/react';
import { useTranslations } from '@/lib/i18n/translations';
import {
  PiSignInError, readPiSignInFailure, sdkNotLoadedReason, type PiSignInFailure,
} from '@/lib/pi-network/sign-in-failure';
import {
  clearSessionToken,
  forgetSessionToken,
  getSessionToken,
  persistSessionToken,
} from '@/lib/auth/session-token-client';
import { refreshSessionState } from '@/lib/auth/session-refresh';
import { clearSignedOutEverywhere, isSignedOutEverywhere } from '@/lib/auth/sign-out-marker';
import Link from 'next/link';

/** Where a failed silent resume is remembered, so it cannot loop. */
const RESUME_KEY = 'va.signin.resume-tried';

/** How long Pi.authenticate() gets inside Pi Browser. */
const PI_AUTH_TIMEOUT_MS = 40_000;

// Outside Pi Browser the SDK script still loads, so the page cannot tell from
// the SDK alone that sign-in is impossible - but Pi.authenticate() there never
// answers. Waiting the full 40 s and then blaming the visitor's connection was
// wrong twice: the connection is fine, and no connection would help. A browser
// that shows no Pi context gets a few seconds to prove otherwise, then the
// message the app already has for "open this in Pi Browser".
const PI_BROWSER_GRACE_MS = 4_000;

/** Only a path inside this app is a valid place to send the user back to. */
function isInternalPath(value: string | null): value is string {
  if (!value || !value.startsWith('/') || value.startsWith('//')) {return false;}
  return !value.includes('\\');
}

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
  const router = useRouter();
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

  // SILENT RESUME. A browser that refuses the third-party session cookie keeps
  // the signed session token instead, but a page load carries no header, so
  // the middleware sent the visitor here even though the session is alive. If
  // a token is stored and the server still accepts it, go back to the page
  // they asked for with a client-side navigation, which does carry the header.
  // One attempt per tab: if that bounces back here, the user gets the button.
  useEffect(() => {
    if (!mounted) {return;}
    // "Sign out everywhere" was pressed in this tab during this visit: the
    // visitor asked to be signed out, so do not resume silently. The button
    // below still signs them back in, deliberately.
    if (isSignedOutEverywhere()) {return;}
    const callbackUrl = new URLSearchParams(window.location.search).get('callbackUrl');
    if (!isInternalPath(callbackUrl)) {return;}
    if (!getSessionToken()) {return;}

    let alreadyTried = false;
    try {
      alreadyTried = window.sessionStorage.getItem(RESUME_KEY) === '1';
      window.sessionStorage.setItem(RESUME_KEY, '1');
    } catch {
      // No sessionStorage: still resume, just without the loop guard.
    }
    if (alreadyTried) {return;}

    fetch('/api/auth/session', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((session) => {
        if (session?.user) {router.replace(callbackUrl);}
      })
      .catch(() => undefined);
  }, [mounted, router]);

  const handlePiNetworkLogin = async () => {
    if (isSdkInitializing || isPiLoading) {return;}
    // An explicit tap is the visitor asking to be signed in again, so the
    // "signed out everywhere" marker no longer applies to this visit.
    clearSignedOutEverywhere();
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
      const outsidePiBrowser = sdkNotLoadedReason() === 'PiBrowserNotDetected';
      // Say it early, but do NOT give up on the attempt: Pi's consent sheet can
      // take longer than this, and an attempt abandoned here still runs - it
      // lands its /api/auth/pi/verify on the server and then its answer is
      // thrown away, so the visitor sees "Pi Browser was not detected" while
      // the server has just signed them in. That was a live regression. The
      // timer now only puts the message on screen; the promise keeps running
      // and wins if it answers.
      const earlyNotice = outsidePiBrowser
        ? setTimeout(() => setFailure((current) => current ?? 'PiBrowserNotDetected'), PI_BROWSER_GRACE_MS)
        : null;
      const piUser = await (async () => {
        try {
          return await withTimeout(
            authenticate(['username', 'payments', 'wallet_address']),
            PI_AUTH_TIMEOUT_MS,
            outsidePiBrowser ? 'PiBrowserNotDetected' : 'PiTimedOut'
          );
        } finally {
          if (earlyNotice !== null) {clearTimeout(earlyNotice);}
        }
      })();
      // The attempt answered: whatever the notice said, it no longer applies.
      setFailure(null);
      // Session is created only through the 'pi-network' provider, which
      // re-verifies the access token with Pi's servers.
      step = 'creating session';
      setPiStep('2/2');
      // signIn() reports failure when the browser refuses to store the
      // NextAuth cookie, even though the server did authenticate the user. The
      // outcome is therefore decided by asking the server which session it
      // actually has, below, not by this call alone.
      let signInFailure: PiSignInFailure | null = null;
      await withTimeout(
        signIn('pi-network', {
          accessToken: piUser.accessToken,
          uid: piUser.uid,
          username: piUser.username,
          redirect: false,
        }),
        20_000,
        'PiServerError'
      ).then((result) => {
        // NextAuth v4 exposes HTTP success and callback errors independently.
        if (!result?.ok || result.error) {
          signInFailure = readPiSignInFailure(result?.error);
        }
      }).catch((err: unknown) => {
        signInFailure = err instanceof PiSignInError ? err.code : 'PiServerError';
      });

      // The server is the only authority on whether a session exists: the
      // cookie it set, or the signed token this tab carries in the header.
      step = 'checking session';
      const check = await withTimeout(
        fetch('/api/auth/session', { cache: 'no-store' }).then((r) => {
          if (!r.ok) {throw new PiSignInError('PiServerError');}
          return r.json();
        }),
        10_000,
        'PiServerError'
      ).catch((err: unknown) => {
        // If signIn() already named the cause, that is the better message.
        if (signInFailure) {throw new PiSignInError(signInFailure);}
        throw err;
      });
      if (!check?.user) {
        // A specific failure from signIn() wins over the generic missing-session one.
        throw new PiSignInError(signInFailure ?? 'PiSessionMissing');
      }

      if (check.via === 'bearer') {
        // Third-party cookies are blocked, so the header session is the
        // session. Keep the token across reloads and navigate client-side so
        // this same tab's requests carry it (a document load cannot).
        persistSessionToken();
        try {
          window.sessionStorage.removeItem(RESUME_KEY);
        } catch {
          // Nothing stored.
        }
        // SessionProvider read /api/auth/session before this token existed and
        // is holding "signed out". Confirm the server sees the session through
        // the token (this request carries it), then have the provider read it
        // again, so the page we land on does not render its signed-out state.
        const confirmed = await withTimeout(
          getSession(),
          10_000,
          'PiServerError'
        ).catch(() => null);
        if (!confirmed?.user) {
          // The token the server just issued is not accepted: better a plain
          // message here than a dashboard that throws the visitor back out.
          clearSessionToken();
          throw new PiSignInError('PiSessionMissing');
        }
        refreshSessionState();
        router.replace(`/${locale}/dashboard`);
      } else {
        // The cookie was kept: this tab needs no JS-readable credential. Drop
        // only this tab's copy - the stored token is shared with every other
        // tab, and a bearer tab has nothing else to sign in with.
        forgetSessionToken();
        // Hard navigation so the very first request already carries the cookie.
        window.location.assign(`/${locale}/dashboard`);
      }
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
