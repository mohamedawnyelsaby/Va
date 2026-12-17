// src/components/legal/LegalDocument.tsx
//
// The shell the two long legal pages share (privacy and terms): an overline, a
// heading whose accent word comes from the locale's own copy, a last-updated
// line and a stack of titled blocks.
//
// Two things live here rather than in the page files:
//
//   dir  — every legal page sets it from localeDirection(locale). The document
//          <html> already carries it, but these pages used to be hardcoded
//          English rendered inside an RTL document, so the English paragraphs
//          came out right-aligned with the full stop at the start of the next
//          line. Declaring the direction on the page itself means a page can
//          never again inherit the wrong one.
//
//   {email} — the address is interpolated here, wrapped in <bdi> so that a
//          Latin address inside an Arabic sentence keeps its own direction and
//          the sentence's full stop stays where it belongs.
import { Fragment } from 'react';
import type { ReactNode } from 'react';
import { localeDirection } from '@/lib/i18n/locales';
import type { LegalDocumentCopy } from '@/lib/i18n/translations';

/** Renders legal copy, replacing the `{email}` token with the real address. */
export function LegalText({ text, email }: { text: string; email: string }): ReactNode {
  if (!text.includes('{email}')) {return <>{text}</>;}
  return (
    <>
      {text.split('{email}').map((part, index) => (
        <Fragment key={index}>
          {index > 0 ? <bdi>{email}</bdi> : null}
          {part}
        </Fragment>
      ))}
    </>
  );
}

export function LegalDocument({
  locale,
  copy,
  email,
}: {
  locale: string;
  copy: LegalDocumentCopy;
  email: string;
}) {
  return (
    <div dir={localeDirection(locale)} style={{ minHeight: '100vh', background: 'var(--vg-bg)', paddingTop: '60px' }}>
      <div style={{ background: 'var(--vg-bg-surface)', borderBottom: '1px solid var(--vg-border)', padding: 'clamp(3rem,6vw,5rem) clamp(1.5rem,7vw,5rem)', textAlign: 'center' }}>
        <div className="vg-overline" style={{ justifyContent: 'center', marginBottom: '1.2rem' }}>{copy.overline}</div>
        <h1 className="vg-display" style={{ fontSize: 'clamp(2rem,5vw,3.5rem)', marginBottom: '1rem' }}>
          {copy.titleLead} <em className="vg-italic">{copy.titleEm}</em>
        </h1>
        <p style={{ fontFamily: 'var(--font-dm-sans)', fontSize: '0.8rem', color: 'var(--vg-text-2)', margin: 0 }}>
          {copy.updated}
        </p>
      </div>

      <div style={{ maxWidth: '760px', margin: '0 auto', padding: 'clamp(2rem,5vw,4rem) clamp(1.5rem,7vw,5rem)' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1px', background: 'var(--vg-border)' }}>
          {copy.sections.map(section => (
            <div key={section.title} style={{ background: 'var(--vg-bg-card)', padding: '1.8rem 2rem' }}>
              <div style={{ fontFamily: 'var(--font-cormorant)', fontSize: '1.3rem', fontWeight: 300, color: 'var(--vg-text)', marginBottom: '0.6rem' }}>{section.title}</div>
              <p style={{ fontFamily: 'var(--font-dm-sans)', fontSize: '0.84rem', color: 'var(--vg-text-2)', lineHeight: 1.8, margin: 0 }}>
                <LegalText text={section.body} email={email} />
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
