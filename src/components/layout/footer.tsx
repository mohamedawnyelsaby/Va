'use client';
// PATH: src/components/layout/footer.tsx
import Link from 'next/link';
import { VG } from '@/lib/tokens';
import { t } from '@/lib/i18n/translations';
import { isProtectedPage } from '@/lib/security/api-policy';

const LINK_SLUGS = {
  Explore:  [['hotels','hotels'],['ai','ai']],
  Account:  [['dashboard','dashboard'],['bookings','bookings'],['favorites','favorites'],['wallet','wallet'],['profile','profile']],
  // FE-23: blog, careers and press were removed from the footer. The pages stay
  // (the URLs still resolve) but the footer stops promising a blog that only
  // says "Coming Soon" and two pages nobody keeps current.
  Company:  [['about','about'],['contact','contact']],
  Legal:    [['privacy','privacy'],['terms','terms'],['cookies','cookies'],['trust','trust'],['help','help']],
};

export function Footer({ locale, isRTL = false }: { locale: string; isRTL?: boolean }) {
  const tr = t(locale);

  const SECTIONS: Record<string, string> = {
    Explore: tr.footer.sections.explore,
    Account: tr.footer.sections.account,
    Company: tr.footer.sections.company,
    Legal:   tr.footer.sections.legal,
  };

  const LINK_LABELS: Record<string, string[]> = {
    Explore: [tr.nav.hotels, tr.nav.aiAssistant],
    Account: [tr.nav.dashboard, tr.pages.bookings.title, tr.nav.favorites, tr.pages.wallet.title, tr.nav.profile],
    Company: tr.footer.companyLinks,
    Legal:   tr.footer.legalLinks,
  };

  return (
    <div
      style={{
        background:  'var(--vg-bg-surface)',
        borderTop:   '1px solid var(--vg-border)',
        // The bottom navigation is fixed to the viewport, so it used to sit over
        // the last lines of the footer (the copyright and "Works on the Pi
        // Network") whenever the page was not scrolled to its very end. Reserve
        // the bar's own height under the footer, inside its background.
        padding:     'clamp(3rem,6vw,5rem) clamp(1.5rem,7vw,5rem) calc(2rem + var(--bnav-total))',
        direction:   isRTL ? 'rtl' : 'ltr',
        position:    'relative',
        overflow:    'hidden',
      }}
    >
      {/* Ambient glow */}
      <div style={{
        position:      'absolute',
        inset:         0,
        background:    'radial-gradient(ellipse 80% 60% at 50% 100%, rgba(123,77,9,0.04) 0%, transparent 70%)',
        pointerEvents: 'none',
      }} />

      <div style={{ position: 'relative', zIndex: 1 }}>

        {/* Main grid */}
        <div style={{
          display:             'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
          gap:                 '2.5rem',
          marginBottom:        '3rem',
          alignItems:          'start',
        }}>

          {/* Brand Column */}
          <div>
            <Link href={`/${locale}`} style={{ textDecoration: 'none' }}>
              <div style={{
                fontFamily:   'var(--font-display)',
                fontSize:     '1.6rem',
                fontWeight:   300,
                color:        'var(--vg-text)',
                marginBottom: '1rem',
              }}>
                Va<em style={{ color: 'var(--vg-gold)', fontStyle: 'italic' }}> Travel</em>
              </div>
            </Link>

            <p style={{
              fontFamily:   'var(--font-ui)',
              fontSize:     VG.font.small,
              color:        'var(--vg-text-2)',
              lineHeight:   1.7,
              maxWidth:     '220px',
              margin:       '0 0 1.5rem',
            }}>
              {tr.footer.description}
            </p>
          </div>

          {/* Link Columns */}
          {Object.entries(LINK_SLUGS).map(([col, items]) => (
            <div key={col}>
              <div style={{
                fontFamily:    'var(--font-space-mono)',
                fontSize:      VG.font.micro,
                letterSpacing: '0.28em',
                textTransform: 'uppercase',
                color:         'var(--vg-gold)',
                marginBottom:  '1.2rem',
              }}>
                {SECTIONS[col]}
              </div>
              {items.map(([, slug], i) => (
                <Link
                  key={String(slug)}
                  href={`/${locale}/${slug}`}
                  // The Account column lists pages behind the sign-in gate. A
                  // signed-out visitor cannot open one, and a prefetch of it is
                  // answered with a 307 that Next turns into a full navigation
                  // to the sign-in page, replacing whatever they were reading.
                  prefetch={!isProtectedPage(`/${slug}`)}
                  style={{
                    display:        'block',
                    marginBottom:   '0.65rem',
                    fontFamily:     'var(--font-ui)',
                    fontSize:       VG.font.small,
                    color:          'var(--vg-text-2)',
                    textDecoration: 'none',
                    transition:     'color 0.2s',
                  }}
                  onMouseEnter={e => (e.currentTarget.style.color = 'var(--vg-gold)')}
                  onMouseLeave={e => (e.currentTarget.style.color = 'var(--vg-text-2)')}
                >
                  {LINK_LABELS[col]?.[i] || slug}
                </Link>
              ))}
            </div>
          ))}
        </div>

        {/* Bottom bar */}
        <div style={{
          borderTop:      '1px solid var(--vg-border)',
          paddingTop:     '1.5rem',
          display:        'flex',
          flexWrap:       'wrap',
          gap:            '1rem',
          justifyContent: 'space-between',
          alignItems:     'center',
        }}>
          <span style={{
            fontFamily:    'var(--font-space-mono)',
            fontSize:      VG.font.micro,
            letterSpacing: '0.2em',
            textTransform: 'uppercase',
            color:         'var(--vg-text-3)',
          }}>
            © {new Date().getFullYear()} {tr.footer.copyright}
          </span>

          <div style={{ display: 'flex', gap: '1.5rem', alignItems: 'center' }}>
            <span style={{
              fontFamily:    'var(--font-space-mono)',
              fontSize:      VG.font.micro,
              letterSpacing: '0.2em',
              textTransform: 'uppercase',
              color:         'var(--vg-text-3)',
            }}>
              {tr.footer.poweredBy}
            </span>
            <div className="vg-badge-outline">
              <span className="dot" />
              {tr.footer.aiPowered}
            </div>
          </div>
        </div>

        {/* Pi's trademark guidelines require this attribution and forbid any
            suggestion that the app is endorsed or sponsored by Pi. */}
        <p style={{
          margin:          '0.9rem 0 0',
          fontFamily:      'var(--font-ui)',
          fontSize:        VG.font.micro,
          color:           'var(--vg-text-3)',
          lineHeight:      1.6,
        }}>
          {tr.footer.piNotice}
        </p>

      </div>
    </div>
  );
}
