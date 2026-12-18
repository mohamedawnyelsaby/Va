import type { Metadata } from 'next';
import { CAREERS_EMAIL } from '@/lib/contact';
import { pageMetadata } from '@/lib/seo';
import { localeDirection } from '@/lib/i18n/locales';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return pageMetadata({ locale, path: '/careers', page: 'careers' });
}

// PATH: src/app/[locale]/careers/page.tsx
// The copy lives here, in both languages. It used to be English-only inside the
// page file, so /ar/careers was an English page right-aligned by the RTL
// container — every full stop landed at the start of its sentence.
interface Copy {
  overline: string;
  titleLead: string;
  titleEm: string;
  intro: string;
  positions: string;
  none: string;
  cta: string;
}

const COPY: Record<string, Copy> = {
  en: {
    overline: 'Join Us',
    titleLead: 'Careers at',
    titleEm: 'Va Travel',
    intro: 'Va Travel is a small, early-stage project. We are not hiring right now, but we are glad to hear from people who want to help.',
    positions: 'Open Positions',
    none: 'There are no open positions at the moment.',
    cta: 'Want to work with us anyway? Send a short note about yourself.',
  },
  ar: {
    overline: 'انضم إلينا',
    titleLead: 'العمل في',
    titleEm: 'Va Travel',
    intro: 'Va Travel مشروع صغير في بداياته. لا نبحث عن موظفين حالياً، لكننا يسعدنا أن نسمع ممن يريد أن يساعد.',
    positions: 'الوظائف المتاحة',
    none: 'لا توجد وظائف متاحة في الوقت الحالي.',
    cta: 'تريد العمل معنا رغم ذلك؟ أرسل لنا نبذة قصيرة عن نفسك.',
  },
};

export default async function CareersPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const copy = COPY[locale] ?? COPY.en;

  return (
    <div dir={localeDirection(locale)} style={{ minHeight: '100vh', background: 'var(--vg-bg)', paddingTop: '60px' }}>
      <div style={{ background: 'var(--vg-bg-surface)', borderBottom: '1px solid var(--vg-border)', padding: 'clamp(4rem,8vw,7rem) clamp(1.5rem,7vw,5rem)', position: 'relative', overflow: 'hidden' }}>
        <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(ellipse 60% 50% at 50% 50%, rgba(201,162,39,0.05) 0%, transparent 70%)', pointerEvents: 'none' }} />
        <div className="vg-overline" style={{ justifyContent: 'center', marginBottom: '1.2rem' }}>{copy.overline}</div>
        <h1 className="vg-display" style={{ fontSize: 'clamp(2.5rem,6vw,5rem)', marginBottom: '1.5rem', textAlign: 'center' }}>
          {copy.titleLead} <em className="vg-italic">{copy.titleEm}</em>
        </h1>
        <p style={{ fontFamily: 'var(--font-dm-sans)', fontSize: '0.9rem', color: 'var(--vg-text-2)', maxWidth: '560px', margin: '0 auto', lineHeight: 1.8, textAlign: 'center' }}>
          {copy.intro}
        </p>
      </div>

      <div style={{ padding: 'clamp(3rem,6vw,5rem) clamp(1.5rem,7vw,5rem)', maxWidth: '900px', margin: '0 auto' }}>
        <div className="vg-overline" style={{ marginBottom: '1rem' }}>{copy.positions}</div>
        <p style={{ fontFamily: 'var(--font-dm-sans)', fontSize: '0.88rem', color: 'var(--vg-text-2)', lineHeight: 1.8 }}>
          {copy.none}
        </p>
        <div style={{ textAlign: 'center', marginTop: '3rem', padding: '2rem', background: 'var(--vg-bg-card)', border: '1px solid var(--vg-border)' }}>
          <div style={{ fontFamily: 'var(--font-dm-sans)', fontSize: '0.86rem', color: 'var(--vg-text-2)', marginBottom: '1rem' }}>
            {copy.cta}
          </div>
          <a href={`mailto:${CAREERS_EMAIL}`} className="vg-btn-primary" style={{ textDecoration: 'none', display: 'inline-flex' }}>
            {CAREERS_EMAIL}
          </a>
        </div>
      </div>
    </div>
  );
}
