// src/components/ui/not-found-body.tsx
// The body of the app's own 404. Two things render it:
//   - src/app/[locale]/not-found.tsx, when a page calls notFound();
//   - src/app/[locale]/404/page.tsx, when src/middleware.ts rewrites a path that
//     does not exist and answers it with a real 404 status.
// No hooks and no 'use client', so either side can render it.
import Link from 'next/link';

export function NotFoundBody({ locale }: { locale: string }) {
  const isAr = locale === 'ar';

  return (
    <main style={{ minHeight: '70dvh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '1rem', padding: '6rem 1.5rem', textAlign: 'center' }}>
      <div style={{ fontFamily: 'var(--font-space-mono)', fontSize: '0.62rem', letterSpacing: '0.3em', textTransform: 'uppercase', color: 'var(--vg-gold)' }}>
        404
      </div>
      <h1 style={{ fontFamily: 'var(--font-cormorant)', fontSize: '2rem', fontWeight: 300, margin: 0 }}>
        {isAr ? 'الصفحة غير موجودة' : 'Page not found'}
      </h1>
      <p style={{ fontFamily: 'var(--font-dm-sans)', fontSize: '0.85rem', color: 'var(--vg-text-3)', maxWidth: 380, margin: 0 }}>
        {isAr ? 'الرابط الذي فتحته غير موجود أو تم نقله.' : 'The link you opened does not exist or has moved.'}
      </p>
      <Link href={'/' + (isAr ? 'ar' : 'en')} className="vg-btn-primary" style={{ textDecoration: 'none', marginTop: '0.5rem' }}>
        {isAr ? 'العودة للرئيسية' : 'Back to home'}
      </Link>
    </main>
  );
}
