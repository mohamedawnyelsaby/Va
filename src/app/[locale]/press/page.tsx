// PATH: src/app/[locale]/press/page.tsx
'use client';
import { PRESS_EMAIL } from '@/lib/contact';

export default function PressPage() {
  return (
    <div style={{ minHeight: '100vh', background: 'var(--vg-bg)', paddingTop: '60px' }}>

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
        <div className="vg-overline" style={{ justifyContent: 'center', marginBottom: '1.2rem' }}>Media</div>
        <h1 className="vg-display" style={{ fontSize: 'clamp(2.5rem,6vw,5rem)', marginBottom: '1.5rem' }}>
          Press &amp; <em className="vg-italic">Media</em>
        </h1>
        <p style={{
          fontFamily: 'var(--font-dm-sans)', fontSize: '0.9rem',
          color: 'var(--vg-text-2)', maxWidth: '540px', margin: '0 auto', lineHeight: 1.8,
        }}>
          For press inquiries and interview requests, send us an email.
        </p>
      </div>

      <div style={{ maxWidth: '900px', margin: '0 auto', padding: 'clamp(3rem,6vw,5rem) clamp(1.5rem,7vw,5rem)' }}>

        <div className="vg-overline" style={{ marginBottom: '1.5rem' }}>In the News</div>
        <p style={{ fontFamily: 'var(--font-dm-sans)', fontSize: '0.88rem', color: 'var(--vg-text-2)', lineHeight: 1.8, marginBottom: '3rem' }}>
          There is no press coverage to show yet.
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
            Media Enquiries
          </div>
          <p style={{
            fontFamily: 'var(--font-dm-sans)', fontSize: '0.86rem',
            color: 'var(--vg-text-2)', marginBottom: '1.5rem', lineHeight: 1.7,
          }}>
            Write to us about interviews, articles or partnerships.
          </p>
          <a href={`mailto:${PRESS_EMAIL}`} className="vg-btn-primary" style={{ textDecoration: 'none', display: 'inline-flex' }}>
            {PRESS_EMAIL}
          </a>
        </div>
      </div>
    </div>
  );
}
