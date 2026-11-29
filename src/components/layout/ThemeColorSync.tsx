'use client';
// PATH: src/components/layout/ThemeColorSync.tsx
// The browser's address-bar colour follows the app's theme (it was gold in both themes).
import { useEffect } from 'react';
import { useTheme } from 'next-themes';

const COLORS = { dark: '#060610', light: '#FFFFFF' } as const;

export default function ThemeColorSync() {
  const { resolvedTheme } = useTheme();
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
