'use client';
// PATH: src/components/layout/navbar.tsx
// Header matching the Va Travel reference design: logo, notifications bell,
// language switcher, Pi Network pill, dark/light toggle. Uses the shared
// `.hdr` / `.pill` / `.notif-*` / `.lang-*` / `.tgl` classes from
// src/app/globals.css so it always stays visually in sync with the rest
// of the app's design tokens (colors, spacing, radii, fonts).

import { useEffect, useRef, useState } from 'react';
import { Bell, Globe } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTheme } from 'next-themes';
import { t } from '@/lib/i18n/translations';
import { usePi } from '@/components/providers/pi-provider';

// FE-31: the language names only. The flags were a Saudi flag for Arabic and a
// British one for English, which labels a language with a country - Arabic is
// spoken in twenty-odd countries and the app serves none of them in particular.
const LANGS: Array<{ code: string; label: string }> = [
  { code: 'ar', label: 'العربية' },
  { code: 'en', label: 'English' },
];

type NotificationItem = { id: number; icon: string; title: string; body: string; unread: boolean };

// Screen-reader labels for the controls whose visible content is an icon only.
// English and Arabic are the locales the app serves; anything else reads English.
const A11Y: Record<string, { themeToggle: string; languageMenu: string }> = {
  en: { themeToggle: 'Toggle dark / light mode', languageMenu: 'Choose language' },
  ar: { themeToggle: 'تبديل الوضع الداكن / الفاتح', languageMenu: 'اختر اللغة' },
};

// There is no notifications API/table yet. This used to return three fake
// "unread" entries built from marketing ticker text, so every visitor (signed
// in or not) saw a red "3" badge for things that were never sent to them.
// Return nothing until real data exists: the badge hides itself at 0 and the
// panel shows its translated empty state. Replace this body with a real fetch.
function useNotifications(): NotificationItem[] {
  return [];
}

export function Navbar({ locale }: { locale: string; isRTL?: boolean }) {
  const tr = t(locale);
  const pathname = usePathname();
  const { resolvedTheme, setTheme } = useTheme();
  const pi = usePi();

  const [mounted, setMounted] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [langOpen, setLangOpen] = useState(false);

  const notifRef = useRef<HTMLDivElement>(null);
  const langRef = useRef<HTMLDivElement>(null);

  const notifications = useNotifications();
  const unreadCount = notifications.filter(n => n.unread).length;

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    function onOutsideClick(e: MouseEvent) {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {setNotifOpen(false);}
      if (langRef.current && !langRef.current.contains(e.target as Node)) {setLangOpen(false);}
    }
    document.addEventListener('mousedown', onOutsideClick);
    return () => document.removeEventListener('mousedown', onOutsideClick);
  }, []);

  const isDark = mounted ? resolvedTheme === 'dark' : true;
  const currentLang = LANGS.find(l => l.code === locale) ?? LANGS[1];

  function switchLocale(code: string) {
    if (code === locale) { setLangOpen(false); return; }
    const segments = pathname.split('/');
    segments[1] = code; // segments[0] is '' before the leading slash
    // usePathname() carries no query string, so /en/search?q=paris used to land
    // on /ar/search with the search dropped. Keep whatever the visitor had.
    window.location.href = (segments.join('/') || `/${code}`) + window.location.search;
  }

  return (
    <header className="hdr">
      <Link href={`/${locale}`} className="logo">
        <div className="logo-mark">✦</div>
        <div>
          <div className="logo-text">Va Travel</div>
          <span className="logo-sub">{tr.header.subtitle}</span>
        </div>
      </Link>

      <div className="hdr-r">
        <div
          ref={notifRef}
          style={{ position: 'relative' }}
          onKeyDown={e => { if (e.key === 'Escape') { setNotifOpen(false); } }}
        >
          <button
            className="notif-btn"
            onClick={() => { setNotifOpen(v => !v); setLangOpen(false); }}
            // The count is visible content, so it is part of the name: an
            // aria-label of "Notifications" alone left the number out of the
            // accessible name, and a voice-control user who says what they see
            // ("Notifications 3") matched nothing.
            aria-label={unreadCount > 0 ? `${tr.header.notifTitle} (${unreadCount})` : tr.header.notifTitle}
            aria-expanded={notifOpen}
            aria-controls="notif-panel"
          >
            <Bell size={18} aria-hidden />
            {/* Rendered only when there is something to count: a "0" that is
                still in the DOM is visible text the name would have to contain.
                Decorative, so it is not announced on top of the name. */}
            {unreadCount > 0 && (
              <div className="notif-badge" aria-hidden>{unreadCount}</div>
            )}
          </button>

          {notifOpen && (
            <div className="notif-panel on" id="notif-panel">
              <div className="notif-hdr">
                <div className="notif-hdr-title">{tr.header.notifTitle}</div>
                <button type="button" className="notif-mark" onClick={() => setNotifOpen(false)}>
                  {tr.header.notifMarkAllRead}
                </button>
              </div>
              <div className="notif-list">
                {notifications.length === 0 ? (
                  <div className="notif-empty">{tr.header.notifEmpty}</div>
                ) : (
                  notifications.map(n => (
                    <div key={n.id} className={`notif-item${n.unread ? ' unread' : ''}`}>
                      <div className="notif-ico">{n.icon}</div>
                      <div>
                        <div className="notif-title">{n.title}</div>
                        {n.body && <div className="notif-body">{n.body}</div>}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        <div
          ref={langRef}
          style={{ position: 'relative' }}
          onKeyDown={e => { if (e.key === 'Escape') { setLangOpen(false); } }}
        >
          <button
            className="pill"
            onClick={() => { setLangOpen(v => !v); setNotifOpen(false); }}
            aria-expanded={langOpen}
            aria-controls="lang-panel"
            aria-label={currentLang.label}
          >
            <Globe size={16} aria-hidden /> <span className="pill-txt">{currentLang.label}</span>
          </button>

          {langOpen && (
            <div className="lang-panel on" id="lang-panel" role="menu" aria-label={A11Y[locale]?.languageMenu ?? A11Y.en.languageMenu}>
              {LANGS.map(l => (
                <button
                  key={l.code}
                  type="button"
                  role="menuitemradio"
                  aria-checked={l.code === locale}
                  className={`lang-opt${l.code === locale ? ' on' : ''}`}
                  onClick={() => switchLocale(l.code)}
                >
                  {l.label}
                </button>
              ))}
            </div>
          )}
        </div>

        <Link
          href={pi.isAuthenticated ? `/${locale}/dashboard` : `/${locale}/auth/signin`}
          className={`pill${pi.isAuthenticated ? ' pill-on' : ''}`}
          // The pill points at the dashboard when signed in, and the dashboard
          // is behind the sign-in gate; never prefetch it.
          prefetch={false}
          aria-label={pi.isAuthenticated && pi.user ? `@${pi.user.username}` : tr.header.piNetwork}
        >
          {/* The mark is drawn in CSS, not written as text: a "π" text node
              inside aria-hidden is still visible text, and the accessible name
              of this link does not contain it, which is what axe reported. */}
          <span className="pill-glyph" aria-hidden />{' '}
          <span className="pill-txt">{pi.isAuthenticated && pi.user ? `@${pi.user.username}` : tr.header.piNetwork}</span>
        </Link>

        <button
          type="button"
          className="tgl"
          onClick={() => setTheme(isDark ? 'light' : 'dark')}
          aria-label={A11Y[locale]?.themeToggle ?? A11Y.en.themeToggle}
        />
      </div>
    </header>
  );
}
