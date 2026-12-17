// @vitest-environment node
//
// <LoadingState> replaced four different waiting styles. These tests pin the
// two things that were broken before it: a route must actually announce that
// it is loading, and the label must be in the language of the URL.
import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { LoadingState, type LoadingVariant } from '@/components/ui/loading-state';

const html = (props: Parameters<typeof LoadingState>[0]) =>
  renderToStaticMarkup(<LoadingState {...props} />);

const count = (markup: string, testId: string) =>
  (markup.match(new RegExp(`data-testid="${testId}"`, 'g')) ?? []).length;

describe('LoadingState', () => {
  it('is announced as a busy status, so a screen reader says something is happening', () => {
    const out = html({});
    expect(out).toContain('role="status"');
    expect(out).toContain('aria-busy="true"');
    expect(out).toContain('aria-live="polite"');
    expect(out).toContain('data-testid="loading-state"');
  });

  it('defaults to the spinner and shows its label', () => {
    const out = html({});
    expect(out).toContain('data-variant="spinner"');
    expect(out).toContain('>Loading<');
    expect(count(out, 'loading-skeleton')).toBe(0);
  });

  it('speaks Arabic on /ar and English everywhere else', () => {
    const ar = html({ locale: 'ar' });
    expect(ar).toContain('جاري التحميل');
    expect(ar).not.toContain('>Loading<');

    const en = html({ locale: 'en' });
    expect(en).toContain('>Loading<');
    expect(en).not.toContain('جاري التحميل');
  });

  it('accepts a page-specific label', () => {
    expect(html({ label: 'Loading hotels...' })).toContain('>Loading hotels...<');
  });

  it('cards: one card per count, each with skeleton shapes', () => {
    const out = html({ variant: 'cards', count: 4 });
    expect(count(out, 'loading-card')).toBe(4);
    expect(count(out, 'loading-skeleton')).toBeGreaterThanOrEqual(16);
  });

  it('cards: falls back to six cards', () => {
    expect(count(html({ variant: 'cards' }), 'loading-card')).toBe(6);
  });

  it('list: one row per count', () => {
    expect(count(html({ variant: 'list', count: 3 }), 'loading-row')).toBe(3);
  });

  it('detail: a hero and a side panel', () => {
    const out = html({ variant: 'detail' });
    expect(count(out, 'loading-detail')).toBe(1);
    expect(count(out, 'loading-skeleton')).toBeGreaterThan(5);
  });

  it('stats: one tile per count, then recent rows', () => {
    const out = html({ variant: 'stats', count: 3 });
    expect(count(out, 'loading-stat')).toBe(3);
    expect(count(out, 'loading-row')).toBe(2);
  });

  it('chat: alternating bubbles', () => {
    expect(count(html({ variant: 'chat', count: 4 }), 'loading-bubble')).toBe(4);
  });

  it('every variant renders something visible', () => {
    const variants: LoadingVariant[] = ['spinner', 'cards', 'list', 'detail', 'stats', 'chat'];
    for (const variant of variants) {
      const out = html({ variant });
      expect(out, variant).toContain(`data-variant="${variant}"`);
      expect(out.length, variant).toBeGreaterThan(200);
    }
  });

  it('uses no emoji (they render differently on every phone)', () => {
    const variants: LoadingVariant[] = ['spinner', 'cards', 'list', 'detail', 'stats', 'chat'];
    for (const variant of variants) {
      expect(html({ variant }), variant).not.toMatch(/\p{Extended_Pictographic}/u);
    }
  });
});
