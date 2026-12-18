// @vitest-environment node
import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('next/navigation', () => ({ usePathname: () => '/en/favorites' }));

import { BottomNav } from '@/components/layout/BottomNav';

const html = renderToStaticMarkup(<BottomNav locale="en" />);

describe('BottomNav', () => {
  it('renders five tabs, each with a vector icon', () => {
    expect((html.match(/<a /g) ?? []).length).toBe(5);
    expect((html.match(/<svg /g) ?? []).length).toBe(5);
  });

  it('does not offer the destinations list, which is empty while the catalogue is closed', () => {
    expect(html).not.toContain('/en/cities');
  });

  it('uses no emoji (they render differently on every phone and cannot take the active colour)', () => {
    expect(html).not.toMatch(/\p{Extended_Pictographic}/u);
  });

  it('marks only the current tab as active, for styling and for screen readers', () => {
    expect((html.match(/aria-current="page"/g) ?? []).length).toBe(1);
    expect(html).toMatch(/class="bni on"[^>]*aria-current="page"[^>]*href="\/en\/favorites"|href="\/en\/favorites"[^>]*class="bni on"/);
  });

  it('carries no unread dot: nothing behind the AI tab ever produced one', () => {
    expect(html).not.toContain('bni-dot');
  });

  it('icons are decorative: hidden from assistive tech', () => {
    expect((html.match(/aria-hidden="true"/g) ?? []).length).toBeGreaterThanOrEqual(5);
  });
});
