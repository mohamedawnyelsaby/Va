import Link from 'next/link';
import { t } from '@/lib/i18n/translations';
import { readPiSignInFailure } from '@/lib/pi-network/sign-in-failure';

// Redirect-based NextAuth failures land here, rather than in the inline form.
export default async function AuthErrorPage({ params, searchParams }: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string | string[] }>;
}) {
  const [{ locale }, { error }] = await Promise.all([params, searchParams]);
  const copy = t(locale).piSignIn;
  const failure = readPiSignInFailure(error);
  return (
    <main style={{ minHeight: '70dvh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '1rem', padding: '6rem 1.5rem', textAlign: 'center' }}>
      <h1 style={{ fontFamily: 'var(--font-cormorant)', fontSize: '2rem', fontWeight: 300, margin: 0 }}>
        {copy.title}
      </h1>
      <p style={{ fontFamily: 'var(--font-dm-sans)', fontSize: '0.85rem', color: 'var(--vg-text-3)', maxWidth: 420, margin: 0 }}>
        {copy.failure[failure]}
      </p>
      <Link href={'/' + locale + '/auth/signin'} className="vg-btn-primary" style={{ textDecoration: 'none', marginTop: '0.5rem' }}>
        {copy.retry}
      </Link>
    </main>
  );
}
