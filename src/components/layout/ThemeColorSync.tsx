'use client';
// PATH: src/components/layout/ThemeColorSync.tsx
// The browser's address-bar colour follows the app's theme (it was gold in both themes).
import { useEffect } from 'react';
import { useTheme } from 'next-themes';

const COLORS = { dark: '#060610', light: '#FFFFFF' } as const;

export default function ThemeColorSync() {
  const { resolvedTheme } = useTheme();
  useEffect(() => {
    // next-themes writes data-theme only when the theme changes. If the attribute
    // is lost after that (the <html> element is re-rendered), put it back.
    if (resolvedTheme !== 'light' && resolvedTheme !== 'dark') {return;}
    const root = document.documentElement;
    const keep = () => {
      if (root.getAttribute('data-theme') !== resolvedTheme) {
        root.setAttribute('data-theme', resolvedTheme);
      }
    };
    keep();
    const observer = new MutationObserver(keep);
    observer.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, [resolvedTheme]);

  useEffect(() => {
    const color = resolvedTheme === 'light' ? COLORS.light : COLORS.dark;
    let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'theme-color';
      document.head.appendChild(meta);
    }
    meta.content = color;
  }, [resolvedTheme]);
  return null;
}
