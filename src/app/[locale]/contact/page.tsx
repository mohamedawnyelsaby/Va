import { SUPPORT_EMAIL } from '@/lib/contact';
import { localeDirection } from '@/lib/i18n/locales';
import { legalCopy } from '@/lib/i18n/translations';
import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/seo';
// PATH: src/app/[locale]/contact/page.tsx

// The address is the one dynamic value on this page, so it stays in
// src/lib/contact.ts and is interpolated into the sentence from the locale's
// own copy. <bdi> keeps a Latin address inside an Arabic sentence reading
// left-to-right, with the sentence's full stop where it belongs.
const EMAIL_TOKEN = '{email}';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return pageMetadata({ locale, path: '/contact', page: 'contact' });
}

export default async function ContactPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const copy = legalCopy(locale).contact;
  const [beforeEmail, ...afterEmail] = copy.body.split(EMAIL_TOKEN);

  return (
    <div dir={localeDirection(locale)} style={{ minHeight: '100vh', background: 'var(--vg-bg)', paddingTop: 'var(--navH)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ textAlign: 'center', padding: '4rem 2rem', maxWidth: '560px' }}>
        <div style={{ height: '1px', background: 'linear-gradient(to right, transparent, var(--vg-gold), transparent)', marginBottom: '2rem', opacity: 0.6 }} />
        <div className="vg-overline" style={{ justifyContent: 'center', marginBottom: '1.2rem' }}>{copy.overline}</div>
        <h1 className="vg-display" style={{ fontSize: 'clamp(2rem,5vw,4rem)', marginBottom: '1.2rem' }}>
          {copy.titleLead} <em className="vg-italic">{copy.titleEm}</em>
        </h1>
        <p style={{ fontFamily: 'var(--font-ui)', fontSize: '0.9rem', color: 'var(--vg-text-2)', lineHeight: 1.8, marginBottom: '2rem' }}>
          {beforeEmail}
          {afterEmail.length > 0 ? <span style={{ color: 'var(--vg-gold)' }}><bdi>{SUPPORT_EMAIL}</bdi></span> : null}
          {afterEmail.join(EMAIL_TOKEN)}
        </p>
        <div className="vg-badge-outline" style={{ display: 'inline-flex' }}><span className="dot" />{copy.badge}</div>
      </div>
    </div>
  );
}
