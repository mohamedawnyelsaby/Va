// PATH: src/app/[locale]/press/page.tsx
import { PRESS_EMAIL } from '@/lib/contact';
import { localeDirection } from '@/lib/i18n/locales';

// Both languages live here. The page used to be English-only, so /ar/press
// served English paragraphs that the RTL container then right-aligned.
interface Copy {
  overline: string;
  titleLead: string;
  titleEm: string;
  intro: string;
  news: string;
  noNews: string;
  contactTitle: string;
  contactBody: string;
}

const COPY: Record<string, Copy> = {
  en: {
    overline: 'Media',
    titleLead: 'Press &',
    titleEm: 'Media',
    intro: 'For press inquiries and interview requests, send us an email.',
    news: 'In the News',
    noNews: 'There is no press coverage to show yet.',
    contactTitle: 'Media Enquiries',
    contactBody: 'Write to us about interviews, articles or partnerships.',
  },
  ar: {
    overline: 'الإعلام',
    titleLead: 'الصحافة',
    titleEm: 'والإعلام',
    intro: 'للاستفسارات الصحفية وطلبات المقابلات، راسلنا بالبريد الإلكتروني.',
    news: 'في الأخبار',
    noNews: 'لا توجد تغطية صحفية لعرضها حتى الآن.',
    contactTitle: 'الاستفسارات الإعلامية',
    contactBody: 'راسلنا بخصوص المقابلات أو المقالات أو الشراكات.',
  },
};

export default async function PressPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const copy = COPY[locale] ?? COPY.en;

  return (
    <div dir={localeDirection(locale)} style={{ minHeight: '100vh', background: 'var(--vg-bg)', paddingTop: '60px' }}>

      {/* Header */}
      <div style={{
        background: 'var(--vg-bg-surface)',
        borderBottom: '1px solid var(--vg-border)',
        padding: 'clamp(4rem,8vw,7rem) clamp(1.5rem,7vw,5rem)',
        textAlign: 'center',
        position: 'relative',
        overflow: 'hidden',
      }}>
        <div style={{
          position: 'absolute', inset: 0, pointerEvents: 'none',
          background: 'radial-gradient(ellipse 60% 50% at 50% 50%, rgba(212,168,83,0.05) 0%, transparent 70%)',
        }} />
        <div className="vg-overline" style={{ justifyContent: 'center', marginBottom: '1.2rem' }}>{copy.overline}</div>
        <h1 className="vg-display" style={{ fontSize: 'clamp(2.5rem,6vw,5rem)', marginBottom: '1.5rem' }}>
          {copy.titleLead} <em className="vg-italic">{copy.titleEm}</em>
        </h1>
        <p style={{
          fontFamily: 'var(--font-dm-sans)', fontSize: '0.9rem',
          color: 'var(--vg-text-2)', maxWidth: '540px', margin: '0 auto', lineHeight: 1.8,
        }}>
          {copy.intro}
        </p>
      </div>

      <div style={{ maxWidth: '900px', margin: '0 auto', padding: 'clamp(3rem,6vw,5rem) clamp(1.5rem,7vw,5rem)' }}>

        <div className="vg-overline" style={{ marginBottom: '1.5rem' }}>{copy.news}</div>
        <p style={{ fontFamily: 'var(--font-dm-sans)', fontSize: '0.88rem', color: 'var(--vg-text-2)', lineHeight: 1.8, marginBottom: '3rem' }}>
          {copy.noNews}
        </p>

        {/* Media Contact */}
        <div style={{
          background: 'var(--vg-bg-card)', border: '1px solid var(--vg-gold-border)',
          padding: '2.5rem', textAlign: 'center',
        }}>
          <div style={{ height: '2px', background: 'linear-gradient(to right, var(--vg-gold), var(--vg-gold-2))', marginBottom: '2rem' }} />
          <div style={{
            fontFamily: 'var(--font-cormorant)', fontSize: '1.5rem',
            fontWeight: 300, color: 'var(--vg-text)', marginBottom: '0.8rem',
          }}>
            {copy.contactTitle}
          </div>
          <p style={{
            fontFamily: 'var(--font-dm-sans)', fontSize: '0.86rem',
            color: 'var(--vg-text-2)', marginBottom: '1.5rem', lineHeight: 1.7,
          }}>
            {copy.contactBody}
          </p>
          <a href={`mailto:${PRESS_EMAIL}`} className="vg-btn-primary" style={{ textDecoration: 'none', display: 'inline-flex' }}>
            {PRESS_EMAIL}
          </a>
        </div>
      </div>
    </div>
  );
}
