// PATH: src/app/[locale]/trust/page.tsx
import { localeDirection } from '@/lib/i18n/locales';
import { legalCopy } from '@/lib/i18n/translations';
import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/seo';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return pageMetadata({ locale, path: '/trust', page: 'trust' });
}

export default async function TrustPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const copy = legalCopy(locale).trust;

  return (
    <div dir={localeDirection(locale)} style={{ minHeight: '100vh', background: 'var(--vg-bg)', paddingTop: '60px' }}>

      {/* Header */}
      <div style={{
        background: 'var(--vg-bg-surface)',
        borderBottom: '1px solid var(--vg-border)',
        padding: 'clamp(4rem,8vw,7rem) clamp(1.5rem,7vw,5rem)',
        textAlign: 'center',
        position: 'relative', overflow: 'hidden',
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
          color: 'var(--vg-text-2)', maxWidth: '540px',
          margin: '0 auto', lineHeight: 1.8,
        }}>
          {copy.intro}
        </p>
      </div>

      {/* Pillars */}
      <div style={{ maxWidth: '1000px', margin: '0 auto', padding: 'clamp(3rem,6vw,5rem) clamp(1.5rem,7vw,5rem)' }}>
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
          gap: '1px',
          background: 'var(--vg-border)',
          marginBottom: '3rem',
        }}>
          {copy.pillars.map(p => (
            <div
              key={p.title}
              className="vg-feat"
              style={{ flexDirection: 'column', gap: '1rem', padding: '2rem' }}
            >
              <div style={{ fontSize: '1.8rem', lineHeight: 1 }}>{p.icon}</div>
              <div style={{
                fontFamily: 'var(--font-cormorant)', fontSize: '1.3rem',
                fontWeight: 300, color: 'var(--vg-text)',
              }}>{p.title}</div>
              <p style={{
                fontFamily: 'var(--font-dm-sans)', fontSize: '0.84rem',
                color: 'var(--vg-text-2)', lineHeight: 1.75, margin: 0,
              }}>{p.desc}</p>
            </div>
          ))}
        </div>

      </div>
    </div>
  );
}
