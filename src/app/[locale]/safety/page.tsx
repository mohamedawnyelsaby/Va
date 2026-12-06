import { SUPPORT_EMAIL } from '@/lib/contact';
// PATH: src/app/[locale]/safety/page.tsx
export default function SafetyPage() {
  const PILLARS = [
    { title: 'Payments Checked on Our Server', desc: 'Every Pi payment is verified against the official Pi Network API before a booking is confirmed.' },
    { title: 'Prices You Can Verify', desc: 'The total is calculated on our server and shown before you pay, so what you see is what is charged.' },
    { title: 'Encrypted Connections', desc: 'Traffic uses HTTPS, and our infrastructure providers encrypt stored data at rest.' },
    { title: 'If Something Goes Wrong', desc: `Email ${SUPPORT_EMAIL} with your booking ID and we will look into it. Refund requests are reviewed individually.` },
  ];

  return (
    <div style={{ minHeight: '100vh', background: 'var(--vg-bg)', paddingTop: '60px' }}>
      <div style={{ background: 'var(--vg-bg-surface)', borderBottom: '1px solid var(--vg-border)', padding: 'clamp(3rem,6vw,5rem) clamp(1.5rem,7vw,5rem)', textAlign: 'center' }}>
        <div className="vg-overline" style={{ justifyContent: 'center', marginBottom: '1.2rem' }}>Peace of Mind</div>
        <h1 className="vg-display" style={{ fontSize: 'clamp(2rem,5vw,3.5rem)', marginBottom: '1rem' }}>
          Safety at <em className="vg-italic">Va Travel</em>
        </h1>
        <p style={{ fontFamily: 'var(--font-dm-sans)', fontSize: '0.88rem', color: 'var(--vg-text-2)', maxWidth: '520px', margin: '0 auto' }}>
          Here is what we do to keep your account, your bookings and your payments safe.
        </p>
      </div>

      <div style={{ maxWidth: '900px', margin: '0 auto', padding: 'clamp(2rem,5vw,4rem) clamp(1.5rem,7vw,5rem)' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1px', background: 'var(--vg-border)' }}>
          {PILLARS.map(p => (
            <div key={p.title} className="vg-feat" style={{ flexDirection: 'column', gap: '0.6rem', padding: '2rem' }}>
              <div style={{ fontFamily: 'var(--font-cormorant)', fontSize: '1.3rem', fontWeight: 300, color: 'var(--vg-text)' }}>{p.title}</div>
              <p style={{ fontFamily: 'var(--font-dm-sans)', fontSize: '0.84rem', color: 'var(--vg-text-2)', lineHeight: 1.7, margin: 0 }}>{p.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
