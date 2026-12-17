// @vitest-environment node
//
// <EmptyState> replaces the four different empty screens. With the catalogue
// closed this is the app's normal state, so it has to carry the page's words,
// offer a way out, and speak the page's language.
import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { Hotel } from 'lucide-react';

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import { EmptyState } from '@/components/ui/empty-state';

const html = (props: Parameters<typeof EmptyState>[0]) =>
  renderToStaticMarkup(<EmptyState {...props} />);

describe('EmptyState', () => {
  it('carries the title and description the page gives it', () => {
    const out = html({
      title: 'No hotels match your search.',
      description: 'Try a different city or clear the filters.',
    });
    expect(out).toContain('No hotels match your search.');
    expect(out).toContain('Try a different city or clear the filters.');
    expect(out).toContain('<h2');
  });

  it('renders an href action as a real link, so it works before hydration', () => {
    const out = html({
      title: 'Nothing saved yet',
      actions: [{ label: 'Explore hotels', href: '/en/hotels' }],
    });
    expect(out).toContain('href="/en/hotels"');
    expect(out).toContain('>Explore hotels<');
    expect(out).toContain('vg-btn-primary');
  });

  it('renders an onClick action as a button', () => {
    const out = html({
      title: 'No attractions found',
      actions: [{ label: 'Clear filters', onClick: () => {} }],
    });
    expect(out).toContain('<button');
    expect(out).toContain('type="button"');
    expect(out).toContain('>Clear filters<');
  });

  it('outline actions use the outline button', () => {
    const out = html({ title: 'x', actions: [{ label: 'Back to home', href: '/en', kind: 'outline' }] });
    expect(out).toContain('vg-btn-outline');
    expect(out).not.toContain('vg-btn-primary');
  });

  it('renders the icon as a vector, hidden from assistive tech', () => {
    const out = html({ title: 'No bookings yet', icon: Hotel });
    expect(out).toContain('<svg');
    expect(out).toContain('aria-hidden="true"');
    expect(out).not.toMatch(/\p{Extended_Pictographic}/u);
  });

  it('renders the overline and footnote when given one', () => {
    const out = html({ title: 'x', overline: 'No results', footnote: <span>support@example.com</span> });
    expect(out).toContain('No results');
    expect(out).toContain('support@example.com');
  });

  it('is RTL when the page is Arabic', () => {
    const ar = html({ title: 'لا توجد فنادق مطابقة لبحثك.', locale: 'ar' });
    expect(ar).toContain('dir="rtl"');
    expect(ar).toContain('لا توجد فنادق مطابقة لبحثك.');

    // English is pinned to ltr: inside an Arabic page an RTL ancestor would
    // otherwise move the full stop to the front of the sentence.
    const en = html({ title: 'No hotels match your search.', locale: 'en' });
    expect(en).toContain('dir="ltr"');
    expect(en).not.toContain('dir="rtl"');
  });

  it('renders nothing extra when a page gives no actions', () => {
    const out = html({ title: 'No hotels match your search.' });
    expect(out).not.toContain('<button');
    expect(out).not.toContain('<a ');
  });

  it('defaults to the section size and can shrink for a card', () => {
    expect(html({ title: 'x' })).toContain('data-size="section"');
    expect(html({ title: 'x', size: 'compact' })).toContain('data-size="compact"');
  });
});
