// PATH: src/app/[locale]/cookies/page.tsx
//
// The third page in the footer's legal column. Like privacy and terms it used
// to be hardcoded English with no locale parameter, so /ar served English here
// too. The copy now lives in translations.ts, and dir comes from the locale.
//
// The gold rule beside each paragraph is written as borderInlineStart so it
// sits on the left in English and on the right in Arabic, where the text
// starts.
import { localeDirection } from '@/lib/i18n/locales';
import { legalCopy } from '@/lib/i18n/translations';
import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/seo';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return pageMetadata({ locale, path: '/cookies', page: 'cookies' });
}

export default async function CookiesPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const copy = legalCopy(locale).cookies;

  return (
    <div dir={localeDirection(locale)} style={{ minHeight: '100vh', background: 'var(--vg-bg)', paddingTop: 'var(--navH)' }}>
      <div style={{ maxWidth: '760px', margin: '0 auto', padding: 'clamp(3rem,6vw,5rem) clamp(1.5rem,7vw,5rem)' }}>
        <div className="vg-overline" style={{ marginBottom: '1.2rem' }}>{copy.overline}</div>
        <h1 className="vg-display" style={{ fontSize: 'clamp(2rem,5vw,3.5rem)', marginBottom: '2.5rem' }}>
          {copy.titleLead} <em className="vg-italic">{copy.titleEm}</em>
        </h1>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          {copy.paragraphs.map((text, index) => (
            <p key={index} style={{ fontFamily: 'var(--font-ui)', fontSize: '0.88rem', color: 'var(--vg-text-2)', lineHeight: 1.8, margin: 0, paddingInlineStart: '1rem', borderInlineStart: '2px solid var(--vg-gold-border)' }}>
              {text}
            </p>
          ))}
        </div>
      </div>
    </div>
  );
}
