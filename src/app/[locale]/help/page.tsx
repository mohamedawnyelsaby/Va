import { SUPPORT_EMAIL } from '@/lib/contact';
// PATH: src/app/[locale]/help/page.tsx
export default function HelpPage() {
  const FAQS = [
    { q: 'How do I book a hotel?', a: 'Search for your destination, select dates, choose a room type, and complete payment with Pi Network.' },
    { q: 'How do Pi payments work?', a: 'Open the app in Pi Browser, sign in with Pi, and confirm the payment in the Pi screen. Completed payments carry a Pi blockchain transaction ID.' },
    { q: 'Can I cancel my booking?', a: `Pending bookings can be cancelled from your dashboard. To cancel or ask for a refund on a paid booking, email ${SUPPORT_EMAIL} with your booking ID. Each request is reviewed individually.` },
    { q: 'Which payment methods do you accept?', a: 'Payments are made in Pi through Pi Network only. Prices are shown in Pi.' },
  ];

  return (
    <div style={{ minHeight: '100vh', background: 'var(--vg-bg)', paddingTop: '60px' }}>
      <div style={{ background: 'var(--vg-bg-surface)', borderBottom: '1px solid var(--vg-border)', padding: 'clamp(3rem,6vw,5rem) clamp(1.5rem,7vw,5rem)', textAlign: 'center' }}>
        <div className="vg-overline" style={{ justifyContent: 'center', marginBottom: '1.2rem' }}>Support</div>
        <h1 className="vg-display" style={{ fontSize: 'clamp(2rem,5vw,3.5rem)', marginBottom: '1rem' }}>
          Help <em className="vg-italic">Center</em>
        </h1>
        <p style={{ fontFamily: 'var(--font-dm-sans)', fontSize: '0.88rem', color: 'var(--vg-text-2)', maxWidth: '480px', margin: '0 auto' }}>
          Need help? Browse the FAQs or email us.
        </p>
      </div>

      <div style={{ maxWidth: '760px', margin: '0 auto', padding: 'clamp(2rem,5vw,4rem) clamp(1.5rem,7vw,5rem)' }}>
        <div className="vg-overline" style={{ marginBottom: '1.5rem' }}>Frequently Asked Questions</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1px', background: 'var(--vg-border)' }}>
          {FAQS.map(faq => (
            <div key={faq.q} style={{ background: 'var(--vg-bg-card)', padding: '1.5rem 2rem' }}>
              <div style={{ fontFamily: 'var(--font-cormorant)', fontSize: '1.2rem', fontWeight: 300, color: 'var(--vg-text)', marginBottom: '0.6rem' }}>{faq.q}</div>
              <p style={{ fontFamily: 'var(--font-dm-sans)', fontSize: '0.84rem', color: 'var(--vg-text-2)', lineHeight: 1.7, margin: 0 }}>{faq.a}</p>
            </div>
          ))}
        </div>

        <div style={{ textAlign: 'center', marginTop: '3rem', padding: '2rem', background: 'var(--vg-bg-card)', border: '1px solid var(--vg-border)' }}>
          <div style={{ fontFamily: 'var(--font-dm-sans)', fontSize: '0.86rem', color: 'var(--vg-text-2)', marginBottom: '1rem' }}>
            Still need help? Send us an email.
          </div>
          <a href={`mailto:${SUPPORT_EMAIL}`} className="vg-btn-primary" style={{ textDecoration: 'none', display: 'inline-flex' }}>
            {SUPPORT_EMAIL}
          </a>
        </div>
      </div>
    </div>
  );
}
