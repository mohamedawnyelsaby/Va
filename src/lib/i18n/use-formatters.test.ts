// @vitest-environment node
//
// The client-side entry point to src/lib/i18n/formatters.ts: a component on
// /ar/... must format with the Arabic locale without being handed a prop.
import { describe, it, expect, vi } from 'vitest';

vi.mock('next/navigation', () => ({ useParams: () => ({ locale: 'ar' }) }));

import { buildFormatters } from './use-formatters';

const DATE = new Date('2026-12-17T12:00:00.000Z');

describe('buildFormatters', () => {
  it('binds the formatters to the page locale', () => {
    const ar = buildFormatters('ar');
    expect(ar.locale).toBe('ar');
    expect(ar.shortDate(DATE)).toBe('17 ديسمبر 2026');
    expect(ar.currency(420)).toContain('US$');
  });

  it('leaves English output exactly as it was', () => {
    const en = buildFormatters('en');
    expect(en.locale).toBe('en');
    expect(en.shortDate(DATE)).toBe('Dec 17, 2026');
    expect(en.currency(420)).toBe('$420');
  });

  it('resolves an unknown locale to English instead of throwing', () => {
    const unknown = buildFormatters('fr');
    expect(unknown.locale).toBe('en');
    expect(unknown.shortDate(DATE)).toBe('Dec 17, 2026');
  });
});
