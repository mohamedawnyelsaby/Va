// @vitest-environment jsdom
//
// FE-12: English-only accessible names on Arabic pages.
//
// The breadcrumb announced `aria-label="Breadcrumb"` and showed the word "Home"
// on every page, Arabic ones included. Both come from the copy now, and the
// lightbox's thumbnail alt is empty because the button around it already has a
// name - a screen reader was reading "thumb 1", "thumb 2" in English.
import { describe, it, expect, afterEach } from 'vitest';
import { mount, type Mounted } from '../../../tests/render';
import { Breadcrumb } from './Breadcrumb';
import { translations } from '@/lib/i18n/translations';

let mounted: Mounted | null = null;

afterEach(() => {
  mounted?.unmount();
  mounted = null;
});

describe('the breadcrumb', () => {
  it('announces and labels itself in the page language', async () => {
    mounted = await mount(<Breadcrumb locale="ar" items={[{ label: 'فندق', href: '/ar/hotels' }]} />);

    const nav = mounted.container.querySelector('nav');
    expect(nav?.getAttribute('aria-label')).toBe(translations.ar.breadcrumbNav.breadcrumb);
    expect(mounted.container.textContent).toContain(translations.ar.breadcrumbNav.home);
    expect(mounted.container.textContent).not.toContain('Home');
  });

  it('stays English on an English page', async () => {
    mounted = await mount(<Breadcrumb locale="en" items={[]} />);
    const nav = mounted.container.querySelector('nav');
    expect(nav?.getAttribute('aria-label')).toBe('Breadcrumb');
    expect(mounted.container.textContent).toContain('Home');
  });
});
