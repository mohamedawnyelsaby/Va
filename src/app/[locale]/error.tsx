'use client';
// PATH: src/app/[locale]/error.tsx
//
// The error boundary the app was missing. src/app/error.tsx (still in place)
// only catches failures above the locale segment, and it is an English grey
// Tailwind card that prints the raw error text. This one sits inside
// [locale]/layout.tsx, so a page that throws keeps the site's header, footer
// and bottom navigation, and speaks the language of the URL it was opened at.
//
// It never renders error.message: that is internal text (and sometimes a
// database or provider string) and means nothing to the person reading it.
// The digest is a server-generated hash, so it is shown as a reference the
// support address can look up.

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { AlertTriangle } from 'lucide-react';
import { EmptyState } from '@/components/ui/empty-state';
import { SUPPORT_EMAIL } from '@/lib/contact';

export default function LocaleError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const pathname = usePathname() || '';
  const isAr = pathname.startsWith('/ar');
  const locale = isAr ? 'ar' : 'en';

  useEffect(() => {
    // Kept from the old boundary: this is where a reporting service hooks in.
    console.error('Application error:', error);
  }, [error]);

  return (
    <main
      dir={isAr ? 'rtl' : 'ltr'}
      style={{
        minHeight: '70dvh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 'clamp(3rem, 7vw, 6rem) clamp(1.25rem, 5vw, 3rem)',
        background: 'var(--vg-bg)',
      }}
    >
      <div style={{ width: '100%', maxWidth: '620px' }}>
        <EmptyState
          locale={locale}
          size="page"
          icon={AlertTriangle}
          overline={isAr ? 'خطأ' : 'Error'}
          title={isAr ? 'حدث خطأ غير متوقع' : 'Something went wrong'}
          description={
            isAr
              ? 'تعذر إكمال هذه الصفحة. يمكنك المحاولة مرة أخرى، أو العودة إلى الصفحة الرئيسية.'
              : 'We could not finish loading this page. Try again, or head back to the home page.'
          }
          actions={[
            { label: isAr ? 'إعادة المحاولة' : 'Try again', onClick: reset, kind: 'primary' },
            { label: isAr ? 'العودة للرئيسية' : 'Back to home', href: `/${locale}`, kind: 'outline' },
          ]}
          footnote={
            <>
              {isAr ? 'إذا استمرت المشكلة، راسلنا على ' : 'If this keeps happening, contact us at '}
              <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>
              {error.digest ? (
                <span
                  style={{
                    display: 'block',
                    marginTop: '0.45rem',
                    fontFamily: 'var(--font-space-mono)',
                    fontSize: '0.62rem',
                    letterSpacing: '0.12em',
                    color: 'var(--vg-text-3)',
                  }}
                >
                  {isAr ? 'المرجع' : 'REF'} {error.digest}
                </span>
              ) : null}
            </>
          }
        />
      </div>
    </main>
  );
}
