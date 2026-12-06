// PATH: src/app/[locale]/about/page.tsx
import { VG } from '@/lib/tokens';

export default function AboutPage() {
  return (
    <div style={{ minHeight: '100vh', background: 'var(--vg-bg)', paddingTop: '60px' }}>

      {/* Hero */}
      <div style={{
        background: 'var(--vg-bg-surface)',
        borderBottom: '1px solid var(--vg-border)',
        padding: `${VG.section.yLg} ${VG.section.x}`,
        textAlign: 'center',
        position: 'relative',
        overflow: 'hidden',
      }}>
        <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(ellipse 60% 50% at 50% 50%, rgba(201,162,39,0.05) 0%, transparent 70%)', pointerEvents: 'none' }} />
        <div className="vg-overline" style={{ justifyContent: 'center', marginBottom: '1.2rem' }}>Our Story</div>
        <h1 className="vg-display" style={{ fontSize: 'clamp(2.5rem,6vw,5rem)', marginBottom: '1.5rem' }}>
          About <em className="vg-italic">Va Travel</em>
        </h1>
        <p style={{ fontFamily: 'var(--font-dm-sans)', fontSize: VG.font.body, color: 'var(--vg-text-2)', maxWidth: '640px', margin: '0 auto', lineHeight: 1.8 }}>
          Va Travel is a travel booking app with an AI assistant, where you pay in Pi through Pi Network. We are an early-stage project, built step by step with the Pi community.
        </p>
      </div>

      {/* Stats */}
      <div style={{
        padding: `${VG.section.y} ${VG.section.x}`,
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
        gap: '1px',
        background: 'var(--vg-border)',
        maxWidth: '1000px',
        margin: '3rem auto 0',
      }}>
        {[
          { num: '8', label: 'Languages', desc: 'Arabic, English, French, Spanish, German, Russian, Chinese and Japanese.' },
          { num: 'π', label: 'Pay with Pi', desc: 'All payments are made in Pi through Pi Network.' },
          { num: 'AI', label: 'Travel assistant', desc: 'Ask Logy AI about hotels, trips and plans in your own language.' },
        ].map(item => (
          <div key={item.label} style={{ background: 'var(--vg-bg-card)', padding: '2rem', textAlign: 'center' }}>
            <div className="vg-stat-num" style={{ fontSize: '2.5rem', marginBottom: '0.4rem' }}>{item.num}</div>
            {/* FIX: 0.48rem → VG.font.micro (0.65rem) */}
            <div style={{ fontFamily: 'var(--font-space-mono)', fontSize: VG.font.micro, letterSpacing: VG.tracking.wide, textTransform: 'uppercase', color: 'var(--vg-text-3)', marginBottom: '0.7rem' }}>{item.label}</div>
            <p style={{ fontFamily: 'var(--font-dm-sans)', fontSize: VG.font.small, color: 'var(--vg-text-2)', lineHeight: 1.6, margin: 0 }}>{item.desc}</p>
          </div>
        ))}
      </div>

      {/* Mission */}
      <div style={{ padding: `${VG.section.y} ${VG.section.x}`, maxWidth: '800px', margin: '0 auto' }}>
        <div className="vg-overline" style={{ marginBottom: '1.5rem' }}>Our Values</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1px', background: 'var(--vg-border)' }}>
          {[
            { title: 'Built for Pi',   desc: 'Travel booking that accepts Pi, made for the Pi community.' },
            { title: 'AI-Assisted',   desc: 'An assistant helps you search and plan. You always review and confirm every booking yourself.' },
            { title: 'Transparent',   desc: 'Prices are shown in Pi, and the amount is calculated by our server and shown before you pay.' },
          ].map(v => (
            <div key={v.title} className="vg-feat" style={{ flexDirection: 'column', gap: '0.6rem', padding: '1.8rem' }}>
              <div style={{ fontFamily: 'var(--font-cormorant)', fontSize: '1.3rem', fontWeight: 300, color: 'var(--vg-text)' }}>{v.title}</div>
              <p style={{ fontFamily: 'var(--font-dm-sans)', fontSize: VG.font.small, color: 'var(--vg-text-2)', lineHeight: 1.7, margin: 0 }}>{v.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
