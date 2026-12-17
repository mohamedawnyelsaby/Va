// PATH: src/app/[locale]/safety/page.tsx
export default function SafetyPage() {
  const PILLARS = [
    { title: 'Pi Payments', desc: 'Hotel bookings are not open yet, so Va Travel is not currently accepting hotel payments.' },
    { title: 'Hotel Pricing', desc: 'Hotel price quotes are not available while bookings are closed.' },
    { title: 'Encrypted Connections', desc: 'Traffic uses HTTPS, and our infrastructure providers encrypt stored data at rest.' },
    { title: 'If Something Goes Wrong', desc: 'If a payment is ever recorded on your account, contact us and we will look into it.' },
  ];

  return (
    <div style={{ minHeight: '100vh', background: 'var(--vg-bg)', paddingTop: '60px' }}>
      <div style={{ background: 'var(--vg-bg-surface)', borderBottom: '1px solid var(--vg-border)', padding: 'clamp(3rem,6vw,5rem) clamp(1.5rem,7vw,5rem)', textAlign: 'center' }}>
        <div className="vg-overline" style={{ justifyContent: 'center', marginBottom: '1.2rem' }}>Peace of Mind</div>
        <h1 className="vg-display" style={{ fontSize: 'clamp(2rem,5vw,3.5rem)', marginBottom: '1rem' }}>
          Safety at <em className="vg-italic">Va Travel</em>
        </h1>
        <p style={{ fontFamily: 'var(--font-dm-sans)', fontSize: '0.88rem', color: 'var(--vg-text-2)', maxWidth: '520px', margin: '0 auto' }}>
          Here is what we do to keep your account safe. Hotel bookings and payments are not open yet.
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
