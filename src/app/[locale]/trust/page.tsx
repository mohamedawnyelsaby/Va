// PATH: src/app/[locale]/trust/page.tsx
export default function TrustPage() {
  const PILLARS = [
    {
      icon: '🔐',
      title: 'Encrypted Connections',
      desc: 'All traffic uses HTTPS, and your data is stored with managed infrastructure providers that encrypt it in transit and at rest. We do not sell Pi Network user data.',
    },
    {
      icon: '⛓️',
      title: 'Payments on Pi Network',
      desc: 'Payments are made in Pi. Every payment is checked on our server against the official Pi Network API before a booking is confirmed, and completed payments carry a Pi blockchain transaction ID.',
    },
    {
      icon: '✅',
      title: 'Prices Set on the Server',
      desc: 'The amount you pay is calculated on our server from the hotel, room and dates you chose, and it is shown to you before you confirm. It cannot be changed from your browser.',
    },
    {
      icon: '🛡️',
      title: 'Protection Against Abuse',
      desc: 'Sign-in and other sensitive requests are rate-limited, and every booking request is validated on the server.',
    },
  ];

  return (
    <div style={{ minHeight: '100vh', background: 'var(--vg-bg)', paddingTop: '60px' }}>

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
        <div className="vg-overline" style={{ justifyContent: 'center', marginBottom: '1.2rem' }}>Peace of Mind</div>
        <h1 className="vg-display" style={{ fontSize: 'clamp(2.5rem,6vw,5rem)', marginBottom: '1.5rem' }}>
          Trust &amp; <em className="vg-italic">Safety</em>
        </h1>
        <p style={{
          fontFamily: 'var(--font-dm-sans)', fontSize: '0.9rem',
          color: 'var(--vg-text-2)', maxWidth: '540px',
          margin: '0 auto', lineHeight: 1.8,
        }}>
          Here is how Va Travel handles your payments and your data.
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
          {PILLARS.map(p => (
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
