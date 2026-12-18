// @vitest-environment node
//
// A link to a page behind the sign-in gate must never be prefetched.
//
// The app router prefetches a link when it comes into view. For a signed-out
// visitor that request is answered 307 to the sign-in page, and a redirected
// RSC response is not a flight payload, so Next turns it into a full navigation
// (router-reducer/fetch-server-response, doMpaNavigation): a prefetch the
// router made on the visitor's behalf replaces the page they were reading with
// the sign-in page. The footer's Account column and the bottom bar are on every
// page, the sign-in page included, so this is where it used to happen.
//
// The rule is pinned here rather than in the components so a new link cannot
// quietly reintroduce it.
import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { isProtectedPage } from '@/lib/security/api-policy';

const links = vi.hoisted(() => [] as Array<{ href: string; prefetch?: boolean }>);

vi.mock('next/link', () => ({
  default: (props: { href: string; prefetch?: boolean; children?: React.ReactNode }) => {
    links.push({ href: props.href, prefetch: props.prefetch });
    return <a href={props.href}>{props.children}</a>;
  },
}));

vi.mock('next/navigation', () => ({ usePathname: () => '/en' }));

import { Footer } from './footer';
import { BottomNav } from './BottomNav';

function renderChrome() {
  links.length = 0;
  renderToStaticMarkup(
    <>
      <Footer locale="en" />
      <BottomNav locale="en" />
    </>
  );
  return links.slice();
}

const withoutLocale = (href: string) => href.replace(/^\/[a-z]{2}(?=\/|$)/, '') || '/';

describe('links to pages behind the sign-in gate', () => {
  it('are never prefetched, in the footer or the bottom bar', () => {
    const rendered = renderChrome();
    const gated = rendered.filter((link) => isProtectedPage(withoutLocale(link.href)));

    expect(gated.length).toBeGreaterThan(0);
    for (const link of gated) {
      expect({ href: link.href, prefetch: link.prefetch }).toEqual({ href: link.href, prefetch: false });
    }
  });

  it('covers every gated page the shared chrome offers', () => {
    const rendered = renderChrome();
    const gated = rendered
      .filter((link) => isProtectedPage(withoutLocale(link.href)))
      .map((link) => withoutLocale(link.href))
      .sort();

    // Footer Account column: dashboard, bookings, favorites, wallet, profile.
    // Bottom bar: favorites, profile.
    expect(gated).toEqual([
      '/bookings', '/dashboard', '/favorites', '/favorites', '/profile', '/profile', '/wallet',
    ]);
  });

  it('leaves the public links alone, so the rest of the site still prefetches', () => {
    const rendered = renderChrome();
    const publicLinks = rendered.filter((link) => !isProtectedPage(withoutLocale(link.href)));

    expect(publicLinks.length).toBeGreaterThan(0);
    expect(publicLinks.every((link) => link.prefetch !== false)).toBe(true);
  });
});
