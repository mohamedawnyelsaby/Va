// src/lib/routes.ts
// The page segments that exist under src/app/[locale].
//
// This list is load-bearing: src/middleware.ts answers 404 for a path whose
// first segment is not in it, because the status has to be decided before the
// response starts (see the comment there). A page that is missing from the list
// therefore answers 404 in production, so src/lib/routes.test.ts reads the app
// directory and fails the moment the two disagree.
//
// Keep it to directory names only. A segment whose folder holds no page.tsx of
// its own (auth, dev, t) is still a real segment: its pages live one level down.

export const PAGE_SEGMENTS: readonly string[] = [
  '404',
  'about',
  // The admin refund queue (PAY-17). Without it here the middleware answers 404
  // for the first segment and the page is unreachable in production.
  'admin',
  'ai',
  'attractions',
  'auth',
  'blog',
  'booking',
  'bookings',
  'careers',
  'cities',
  'contact',
  'cookies',
  'dashboard',
  'dev',
  'favorites',
  'help',
  'hotels',
  'plan',
  'press',
  'privacy',
  'profile',
  'restaurants',
  'safety',
  'search',
  'settings',
  't',
  'terms',
  'trust',
  'wallet',
];

/** Is `segment` (the first path segment after the locale) a page the app has? */
export function isKnownPageSegment(segment: string): boolean {
  return PAGE_SEGMENTS.includes(segment);
}
