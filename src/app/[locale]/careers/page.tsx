import { CAREERS_EMAIL } from '@/lib/contact';

export default function CareersPage() {
  return (
    <div style={{ minHeight: '100vh', background: 'var(--vg-bg)', paddingTop: '60px' }}>
      <div style={{ background: 'var(--vg-bg-surface)', borderBottom: '1px solid var(--vg-border)', padding: 'clamp(4rem,8vw,7rem) clamp(1.5rem,7vw,5rem)', position: 'relative', overflow: 'hidden' }}>
        <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(ellipse 60% 50% at 50% 50%, rgba(201,162,39,0.05) 0%, transparent 70%)', pointerEvents: 'none' }} />
        <div className="vg-overline" style={{ justifyContent: 'center', marginBottom: '1.2rem' }}>Join Us</div>
        <h1 className="vg-display" style={{ fontSize: 'clamp(2.5rem,6vw,5rem)', marginBottom: '1.5rem', textAlign: 'center' }}>
          Careers at <em className="vg-italic">Va Travel</em>
        </h1>
        <p style={{ fontFamily: 'var(--font-dm-sans)', fontSize: '0.9rem', color: 'var(--vg-text-2)', maxWidth: '560px', margin: '0 auto', lineHeight: 1.8, textAlign: 'center' }}>
          Va Travel is a small, early-stage project. We are not hiring right now, but we are glad to hear from people who want to help.
        </p>
      </div>

      <div style={{ padding: 'clamp(3rem,6vw,5rem) clamp(1.5rem,7vw,5rem)', maxWidth: '900px', margin: '0 auto' }}>
        <div className="vg-overline" style={{ marginBottom: '1rem' }}>Open Positions</div>
        <p style={{ fontFamily: 'var(--font-dm-sans)', fontSize: '0.88rem', color: 'var(--vg-text-2)', lineHeight: 1.8 }}>
          There are no open positions at the moment.
        </p>
        <div style={{ textAlign: 'center', marginTop: '3rem', padding: '2rem', background: 'var(--vg-bg-card)', border: '1px solid var(--vg-border)' }}>
          <div style={{ fontFamily: 'var(--font-dm-sans)', fontSize: '0.86rem', color: 'var(--vg-text-2)', marginBottom: '1rem' }}>
            Want to work with us anyway? Send a short note about yourself.
          </div>
          <a href={`mailto:${CAREERS_EMAIL}`} className="vg-btn-primary" style={{ textDecoration: 'none', display: 'inline-flex' }}>
            {CAREERS_EMAIL}
          </a>
        </div>
      </div>
    </div>
  );
}
