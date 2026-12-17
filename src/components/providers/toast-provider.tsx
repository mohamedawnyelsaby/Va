// src/components/providers/toast-provider.tsx
'use client';
import { Toaster } from 'sonner';

export default function ToastProvider({ dir = 'ltr' }: { dir?: 'ltr' | 'rtl' }) {
  const isRTL = dir === 'rtl';

  return (
    <Toaster
      // Sonner reads `dir` to order the toast content and to pick the side it
      // slides in from; it positions itself with physical left/right, so the
      // corner has to be flipped here as well.
      dir={dir}
      position={isRTL ? 'top-left' : 'top-right'}
      toastOptions={{
        className: 'toast',
        duration: 4000,
        style: {
          background: 'hsl(var(--background))',
          color: 'hsl(var(--foreground))',
          border: '1px solid hsl(var(--border))',
          // Sonner puts a system sans-serif stack on its container, which beat
          // the page font and made every Arabic toast look like a different
          // product. --app-font is the font of the page's locale (globals.css).
          fontFamily: 'var(--app-font, var(--font-ar))',
        },
      }}
    />
  );
}
