// ═══════════════════════════════════════════
// المسار: src/components/providers/index.tsx
// ═══════════════════════════════════════════
'use client';
import { ThemeProvider } from './theme-provider';
import { QueryProvider } from './query-provider';
import { I18nProvider } from './i18n-provider';
import { PiProvider } from './pi-provider';
import ToastProvider from './toast-provider';
import ModalProvider from './modal-provider';
import { TooltipProvider } from './tooltip-provider';
import { SessionProvider } from 'next-auth/react';
import type { Session } from 'next-auth';
import { DEFAULT_LOCALE, htmlLangAttributes, normalizeLocale } from '@/lib/i18n/locales';

interface ProvidersProps {
  children: React.ReactNode;
  /** The locale of the page, from the [locale] segment. */
  locale?: string;
  session?: Session | null;
}

/**
 * The client tree for one locale.
 *
 * Toasts and modals are rendered by providers that live at the root of this
 * tree, so they must be inside the locale scope and not beside it: outside it
 * they inherited the document defaults (left-to-right, Latin font) and an
 * Arabic toast appeared on the wrong side in the wrong typeface.
 *
 * The scope carries lang/dir/data-locale as well as the <html> element does, so
 * anything mounted here — including a portal that lands outside the page body —
 * still inherits the right direction. The toast provider is also handed the
 * direction explicitly, because it positions itself with physical left/right.
 */
export function Providers({ children, locale = DEFAULT_LOCALE, session }: ProvidersProps) {
  const activeLocale = normalizeLocale(locale);
  const { dir } = htmlLangAttributes(activeLocale);

  return (
    <SessionProvider session={session}>
      <ThemeProvider>
        <QueryProvider>
          <I18nProvider locale={activeLocale}>
            <div lang={activeLocale} dir={dir} data-locale={activeLocale} className="locale-scope">
              <PiProvider>
                <TooltipProvider>
                  {children}
                  <ModalProvider />
                  <ToastProvider dir={dir} />
                </TooltipProvider>
              </PiProvider>
            </div>
          </I18nProvider>
        </QueryProvider>
      </ThemeProvider>
    </SessionProvider>
  );
}
