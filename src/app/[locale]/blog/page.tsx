import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/seo';
import { localeDirection } from '@/lib/i18n/locales';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return pageMetadata({ locale, path: '/blog', page: 'blog' });
}

// PATH: src/app/[locale]/blog/page.tsx
// Copy in both languages. The page was English-only, so /ar/blog showed an
// English page inside the Arabic site.
interface Copy {
  overline: string;
  titleLead: string;
  titleEm: string;
  intro: string;
  soon: string;
}

const COPY: Record<string, Copy> = {
  en: {
    overline: 'Blog',
    titleLead: 'Va Travel',
    titleEm: 'Blog',
    intro: 'Travel tips, destination guides, and Pi Network updates. Coming soon.',
    soon: 'Coming Soon',
  },
  ar: {
    overline: 'المدونة',
    titleLead: 'مدونة',
    titleEm: 'Va Travel',
    intro: 'نصائح السفر، وأدلة الوجهات، وأخبار شبكة Pi. قريباً.',
    soon: 'قريباً',
  },
};

export default async function BlogPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const copy = COPY[locale] ?? COPY.en;

  return (
    <div dir={localeDirection(locale)} style={{ minHeight: '100vh', background: 'var(--vg-bg)', paddingTop: 'var(--navH)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ textAlign: 'center', padding: '4rem 2rem' }}>
        <div style={{ position: 'relative', display: 'inline-block' }}>
          <div style={{ height: '1px', background: 'linear-gradient(to right, transparent, var(--vg-gold), transparent)', marginBottom: '2rem', opacity: 0.6 }} />
        </div>
        <div className="vg-overline" style={{ justifyContent: 'center', marginBottom: '1.2rem' }}>{copy.overline}</div>
        <h1 className="vg-display" style={{ fontSize: 'clamp(2.5rem,6vw,5rem)', marginBottom: '1.2rem' }}>
          {copy.titleLead} <em className="vg-italic">{copy.titleEm}</em>
        </h1>
        <p style={{ fontFamily: 'var(--font-ui)', fontSize: '0.9rem', color: 'var(--vg-text-2)', maxWidth: '480px', margin: '0 auto 2.5rem', lineHeight: 1.8 }}>
          {copy.intro}
        </p>
        <div className="vg-badge-outline" style={{ display: 'inline-flex' }}>
          <span className="dot" />{copy.soon}
        </div>
      </div>
    </div>
  );
}
