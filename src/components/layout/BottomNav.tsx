'use client';
// PATH: src/components/layout/BottomNav.tsx
// Five-tab mobile bottom navigation matching the reference design
// (Home / Plan / AI / Saved / Me). Uses the shared `.bnav` /
// `.bni` / `.bico` / `.bni-dot` classes from src/app/globals.css.
//
// The Explore tab pointed at /[locale]/cities. That page can only list cities
// that have a real, bookable hotel, and the catalogue is closed, so the tab led
// to an empty page. The page stays (it now says when destinations open); the
// nav entry does not.

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Heart, Home, Plane, Sparkles, User, type LucideIcon } from 'lucide-react';
import { t } from '@/lib/i18n/translations';
import { isProtectedPage } from '@/lib/security/api-policy';

// The nav is an icon row on phones, so its accessible name is the only label a
// screen reader gets. It was hardcoded English on the Arabic site.
const NAV_LABELS: Record<string, string> = {
  en: 'Main navigation',
  ar: 'التنقل الرئيسي',
};

export function BottomNav({ locale }: { locale: string }) {
  const pathname = usePathname();
  const tr = t(locale);

  // Vector icons instead of emoji: emoji are drawn by each phone maker's font,
  // so the bar looked different on every device and could not take the
  // active-tab colour. These inherit the tab colour (gold when active).
  const items: Array<{ href: string; label: string; Icon: LucideIcon }> = [
    { href: `/${locale}`, label: tr.bottomNav.home, Icon: Home },
    { href: `/${locale}/plan`, label: tr.bottomNav.plan, Icon: Plane },
    { href: `/${locale}/ai`, label: tr.bottomNav.ai, Icon: Sparkles },
    { href: `/${locale}/favorites`, label: tr.bottomNav.saved, Icon: Heart },
    { href: `/${locale}/profile`, label: tr.bottomNav.me, Icon: User },
  ];

  const isActive = (href: string) =>
    href === `/${locale}` ? pathname === href : pathname.startsWith(href);

  return (
    <nav className="bnav" aria-label={NAV_LABELS[locale] ?? NAV_LABELS.en}>
      {items.map(({ href, label, Icon }) => {
        const active = isActive(href);
        return (
          <Link
            key={href}
            href={href}
            className={`bni${active ? ' on' : ''}`}
            aria-current={active ? 'page' : undefined}
            // Saved and Me are behind the sign-in gate: a signed-out visitor
            // cannot open them, and the 307 a prefetch gets becomes a full
            // navigation to sign-in.
            prefetch={!isProtectedPage(href.replace(`/${locale}`, '') || '/')}
          >
            <span className="bico" style={{ display: 'flex' }}>
              <Icon size={22} strokeWidth={active ? 2.2 : 1.7} aria-hidden fill={active && Icon === Heart ? 'currentColor' : 'none'} />
            </span>
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
