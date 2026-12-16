'use client';
// src/app/[locale]/not-found.tsx
// Next renders this for any unmatched path inside a locale, so /ar/anything
// answers in Arabic with the site's chrome instead of Next's English 404.
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export default function LocaleNotFound() {
  const pathname = usePathname() || '';
  const isAr = pathname.startsWith('/ar');
  const locale = isAr ? 'ar' : 'en';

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
      <Link href={'/' + locale} className="vg-btn-primary" style={{ textDecoration: 'none', marginTop: '0.5rem' }}>
        {isAr ? 'العودة للرئيسية' : 'Back to home'}
      </Link>
    </main>
  );
}
