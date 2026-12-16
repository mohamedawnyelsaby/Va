import Link from 'next/link';

// src/app/[locale]/auth/error/page.tsx
// NextAuth sends every failed sign-in here (src/lib/auth/options.ts). Without
// this page a failed Pi sign-in landed on a 404.
export default async function AuthErrorPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const isAr = locale === 'ar';
  return (
    <main style={{ minHeight: '70dvh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '1rem', padding: '6rem 1.5rem', textAlign: 'center' }}>
      <h1 style={{ fontFamily: 'var(--font-cormorant)', fontSize: '2rem', fontWeight: 300, margin: 0 }}>
        {isAr ? 'تعذّر تسجيل الدخول' : 'Sign-in failed'}
      </h1>
      <p style={{ fontFamily: 'var(--font-dm-sans)', fontSize: '0.85rem', color: 'var(--vg-text-3)', maxWidth: 420, margin: 0 }}>
        {isAr
          ? 'لم نتمكن من تأكيد حساب Pi الخاص بك. افتح التطبيق داخل Pi Browser وحاول مرة أخرى.'
          : 'We could not confirm your Pi account. Open the app inside the Pi Browser and try again.'}
      </p>
      <Link href={'/' + locale + '/auth/signin'} className="vg-btn-primary" style={{ textDecoration: 'none', marginTop: '0.5rem' }}>
        {isAr ? 'حاول مرة أخرى' : 'Try again'}
      </Link>
    </main>
  );
}
