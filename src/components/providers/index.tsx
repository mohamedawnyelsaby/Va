// ═══════════════════════════════════════════
// المسار: src/components/providers/index.tsx
// ═══════════════════════════════════════════
'use client';
import { useEffect, useState } from 'react';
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
import { SESSION_REFRESH_EVENT } from '@/lib/auth/session-refresh';

interface ProvidersProps {
  children: React.ReactNode;
  /** The locale of the page, from the [locale] segment. */
  locale?: string;
  session?: Session | null;
}

/**
 * Holds SessionProvider, and re-creates it when the session credential changes.
 *
 * SessionProvider reads /api/auth/session once per mount and then answers every
 * useSession() from memory. In a browser that refuses the third-party cookie
 * the credential is a header token that only exists after the sign-in finishes,
 * so the provider has already cached "signed out" by the time it does. next-auth
 * v4 cannot refresh that cache in the tab that owns it (see
 * src/lib/auth/session-refresh.ts for the two calls that look like they can and
 * do not), so the fix is a new mount: the key below replaces the provider, its
 * first fetch carries the token, and the pages that gate on useSession see the
 * account instead of the signed-out state.
 *
 * The remount takes the tree under it with it. That is deliberate and cheap
 * where it happens: the event is raised once, right after a sign-in, as the app
 * leaves the sign-in page.
 */
function SessionBoundary({ children, initialSession }: { children: React.ReactNode; initialSession?: Session | null }) {
  const [generation, setGeneration] = useState(0);

  useEffect(() => {
    const onRefresh = () => setGeneration((current) => current + 1);
    window.addEventListener(SESSION_REFRESH_EVENT, onRefresh);
    return () => window.removeEventListener(SESSION_REFRESH_EVENT, onRefresh);
  }, []);

  return (
    <SessionProvider key={generation} session={initialSession}>
      {children}
    </SessionProvider>
  );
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
    <SessionBoundary initialSession={session}>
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
    </SessionBoundary>
  );
}
