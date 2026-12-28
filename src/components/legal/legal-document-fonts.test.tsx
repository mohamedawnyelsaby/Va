// @vitest-environment jsdom
//
// F6, the component the review named: LegalDocument.tsx:55,64,65 pinned
// var(--font-dm-sans) and var(--font-cormorant) inline, so on /ar the privacy
// and terms pages asked for a Latin-only face and the browser fell back to its
// default Arabic one. Those declarations now name the locale-aware tokens, the
// same way inputBase does.
import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { LegalDocument } from './LegalDocument';
import type { LegalDocumentCopy } from '@/lib/i18n/translations';

const COPY: LegalDocumentCopy = {
  overline: 'قانوني',
  titleLead: 'سياسة',
  titleEm: 'الخصوصية',
  updated: 'آخر تحديث: 1 ديسمبر 2026',
  sections: [{ title: 'المعلومات التي نجمعها', body: 'نحتفظ بالحد الأدنى. راسلنا على {email}.' }],
};

describe('LegalDocument type', () => {
  it('asks for the locale-aware families, not the Latin-only ones', () => {
    const html = renderToStaticMarkup(<LegalDocument locale="ar" copy={COPY} email="hello@va.example" />);

    expect(html).toContain('var(--font-ui)');
    expect(html).toContain('var(--font-display)');
    expect(html).not.toContain('var(--font-dm-sans)');
    expect(html).not.toContain('var(--font-cormorant)');
  });

  it('renders the same structure in English', () => {
    const html = renderToStaticMarkup(<LegalDocument locale="en" copy={COPY} email="hello@va.example" />);

    expect(html).toContain('var(--font-ui)');
    expect(html).toContain('var(--font-display)');
  });
});
