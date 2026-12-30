// src/middleware.ts
// Edge middleware: locale routing, security headers, CORS allowlist and
// session enforcement (see src/lib/security/api-policy.ts for the rules).
//
// SECURITY
// - /api/*: an unknown Origin is rejected with 403; every API path is
//   deny-by-default and needs a session unless explicitly public or
//   self-authenticated (webhook signature / cron secret / seed secret).
// - Sensitive pages (profile, wallet, bookings, ...) redirect to sign-in
//   without a session.
// - This is a first gate only: it checks that a valid, signed session exists -
//   the NextAuth cookie, or the bearer token a browser that refuses the
//   third-party cookie carries instead. Route handlers still re-check the user
//   in the database (requireUser / requireAdmin), which is what revokes
//   deactivated users and sessions older than a password change.

import { NextRequest, NextResponse } from 'next/server';
import { getToken } from 'next-auth/jwt';
import { SUPPORTED_LOCALES } from '@/lib/i18n/locales';
import { HIDDEN_SLUGS } from '@/lib/features';
import { isKnownPageSegment } from '@/lib/routes';
import { networkForHost } from '@/lib/pi-network/host-network';
import { readBearerToken, verifySessionToken } from '@/lib/auth/session-token';
import {
  classifyApi,
  getAllowedOrigins,
  isOriginAllowed,
  isProtectedPage,
} from '@/lib/security/api-policy';
import { FRAME_ANCESTORS, cspHeadersForHost } from '@/lib/security/csp';

// Must match src/app/[locale]/layout.tsx and Locale in lib/i18n/translations.ts:
// a locale accepted here but not there redirects visitors to a 404.
const locales = SUPPORTED_LOCALES as readonly string[];
const defaultLocale = 'en';

// Pi domain-ownership validation keys, one per registered app. Both
// va-pied.vercel.app (Testnet app) and va-mainnet.vercel.app (Mainnet
// app) are aliases of this same Vercel deployment, so a single static
// public/validation-key.txt can't serve both — Pi checks
// https://<domain>/validation-key.txt and expects a different value
// per domain. These values are meant to be public (that's the whole
// point of the file), so hardcoding them here is fine.
const VALIDATION_KEYS: Record<string, string> = {
  'va-pied.vercel.app': 'ff33e9722c38cad2f0ff491e01f3e70d21c695368d78af8299537117183c830762b90b777d192b4a9704c48c4e302225f601e2604056043d4a3f59a1e362e301',
  'va-mainnet.vercel.app': 'd94228e67abeffc15c2ad34a613cfd7af51201db1e5502a7767807cdae9a1904393a0d011dd22f83412da289a1cbc973853b1f1d642e5920d460812aa828f3b3',
};

// Reads and verifies the session, from the signed NextAuth session cookie or
// from an `Authorization: Bearer` session token. The cookie name must match the
// one configured in src/lib/auth/options.ts. Any failure means "no session"
// (fail closed).
//
// Both transports are only *signature and expiry* checks here, which is all the
// cookie path ever did: the database checks (isActive, session version) run in
// the route handlers and server components, where the session is resolved again
// through src/lib/auth/session.ts. This gate stays edge-safe and stateless.
async function readSession(request: NextRequest): Promise<{ id?: string; sub?: string } | null> {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret) {return null;}
  try {
    const secure = process.env.NODE_ENV === 'production';
    const cookieToken = await getToken({
      req: request,
      secret,
      secureCookie: secure,
      cookieName: secure ? '__Secure-next-auth.session-token' : 'next-auth.session-token',
    });
    if (cookieToken) {return cookieToken;}
  } catch {
    // Fall through: a malformed cookie must not stop a valid header session.
  }

  // Browsers that block third-party cookies never keep the cookie (the app
  // runs in an iframe on another registrable domain), so the client carries
  // the same session in a header instead.
  const bearer = readBearerToken(request.headers.get('authorization'));
  if (!bearer) {return null;}
  const claims = await verifySessionToken(bearer, secret);
  if (!claims) {return null;}
  return { id: claims.sub, sub: claims.sub };
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const unlocalizedPath = pathname.replace(/^\/[a-z]{2}(?=\/|$)/, '').replace(/\/+$/, '') || '/';
  if (unlocalizedPath === '/dev/a2u-test' && networkForHost(request.headers.get('host')) === 'mainnet') {
    return new NextResponse('Not Found', { status: 404 });
  }

  // ✅ Serve the correct per-domain Pi validation key before any of the
  // generic static-file/dotted-path skip logic below would otherwise
  // catch this same path and pass it straight to the single static file.
  if (pathname === '/validation-key.txt') {
    const host = request.headers.get('host')?.split(':')[0] ?? '';
    const key = VALIDATION_KEYS[host];
    if (key) {
      return new NextResponse(key, {
        status: 200,
        headers: { 'Content-Type': 'text/plain' },
      });
    }
    // Unknown host — fall through to the static public/validation-key.txt file.
  }

  // ✅ API routes: CORS allowlist + session enforcement. Handled BEFORE the
  // static-file skip below so a dotted path (e.g. /api/hotels/a.b) can never
  // slip past these checks.
  if (pathname.startsWith('/api/')) {
    const origin = request.headers.get('origin');
    const ownOrigin = request.nextUrl.origin;

    if (origin && !isOriginAllowed(origin, ownOrigin, getAllowedOrigins())) {
      return NextResponse.json({ error: 'Origin not allowed' }, { status: 403 });
    }

    const corsHeaders = new Headers();
    if (origin) {
      corsHeaders.set('Access-Control-Allow-Origin', origin);
      corsHeaders.set('Vary', 'Origin');
      corsHeaders.set('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
      corsHeaders.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    }

    // Preflight carries no credentials; answer it for allowed origins only.
    if (request.method === 'OPTIONS') {
      return new NextResponse(null, { status: 204, headers: corsHeaders });
    }

    if (classifyApi(pathname, request.method) === 'protected') {
      const token = await readSession(request);
      if (!token) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401, headers: corsHeaders });
      }
    }

    // CLOSED CATALOGUE. Every hotel, attraction and restaurant row in this
    // deployment was generated from a template: no supplier, no external
    // reference, no property behind it. Two independent layers keep it closed:
    // this gate, which refuses regardless of the data, and the provenance
    // filter in the route handlers (src/lib/catalog.ts), which only lists a row
    // that names a supplier and its reference. CATALOG_OPEN=true lifts the gate
    // only; a listing still has to be real to appear.
    if (process.env.CATALOG_OPEN !== 'true') {
      if (pathname === '/api/hotels') {
        return NextResponse.json(
          { hotels: [], pagination: { page: 1, limit: 0, total: 0, totalPages: 0 } },
          { headers: corsHeaders }
        );
      }
      if (pathname === '/api/bookings' && request.method === 'POST') {
        return NextResponse.json(
          { error: 'Bookings are closed until real listings are available' },
          { status: 409, headers: corsHeaders }
        );
      }
      if (
        pathname.startsWith('/api/hotels/') ||
        pathname === '/api/attractions' || pathname.startsWith('/api/attractions/') ||
        pathname === '/api/restaurants' || pathname.startsWith('/api/restaurants/')
      ) {
        return NextResponse.json({ error: 'Not found' }, { status: 404, headers: corsHeaders });
      }
    }

    const response = NextResponse.next();
    corsHeaders.forEach((value, key) => response.headers.set(key, value));
    return response;
  }

  // ✅ Skip static files and images
  if (
    pathname.startsWith('/_next/') ||
    pathname.startsWith('/favicon') ||
    pathname.startsWith('/apple-touch') ||
    pathname.startsWith('/og-image') ||
    pathname.startsWith('/icons') ||
    pathname.startsWith('/screenshots') ||
    pathname.includes('.')
  ) {
    return NextResponse.next();
  }

  // Locales that are no longer advertised. The app only translates English and
  // Arabic, so an old link to /fr/... lands on the English page rather than an
  // English page behind a French URL.
  const firstSegment = pathname.split('/')[1] ?? '';
  const RETIRED_LOCALES = ['fr', 'es', 'de', 'zh', 'ja', 'ru'];
  if (RETIRED_LOCALES.includes(firstSegment)) {
    const url = request.nextUrl.clone();
    url.pathname = '/en' + pathname.slice(firstSegment.length + 1);
    return NextResponse.redirect(url, 308);
  }

  // ✅ Locale detection and redirect
  const pathnameHasLocale = locales.some(
    (locale) => pathname.startsWith(`/${locale}/`) || pathname === `/${locale}`
  );

  if (!pathnameHasLocale) {
    const url = request.nextUrl.clone();

    const localeCookie = request.cookies.get('NEXT_LOCALE')?.value;
    const acceptLanguage = request.headers.get('accept-language');

    let detectedLocale = defaultLocale;

    if (localeCookie && locales.includes(localeCookie)) {
      detectedLocale = localeCookie;
    } else if (acceptLanguage) {
      const preferred = acceptLanguage.split(',')[0].split('-')[0];
      if (locales.includes(preferred)) {
        detectedLocale = preferred;
      }
    }

    url.pathname = `/${detectedLocale}${pathname}`;
    return NextResponse.redirect(url);
  }

  // ✅ A path the app does not have answers 404 here, inside the locale layout.
  //
  // It cannot be left to notFound() in the page. Every route streams through
  // [locale]/loading.tsx, so a notFound() thrown while rendering reaches the
  // visitor after the 200 shell has already been sent, and the status can no
  // longer be changed (measured: a page that calls notFound() answers 200). A
  // path that matches no route at all does get a 404, but Next serves it
  // outside this layout: a blank page with no header, no footer and an empty
  // lang, English under /ar. Middleware runs before the response starts, so the
  // status is decided here and the visitor still gets the app's own 404 page,
  // in the URL's language, inside the layout.
  //
  // unlocalizedPath is the path with the locale and any trailing slash removed
  // (see the top of this function); '/' is the home page.
  const pathLocale = pathname.split('/')[1];
  const pageSegment = unlocalizedPath.split('/')[1] ?? '';
  const answerNotFound = () => {
    const url = request.nextUrl.clone();
    url.pathname = `/${pathLocale}/404`;
    return NextResponse.rewrite(url, { status: 404 });
  };

  if (unlocalizedPath !== '/' && !isKnownPageSegment(pageSegment)) {
    return answerNotFound();
  }

  // A page whose content does not exist answers 404 with that status too. Two
  // cases, both pages that render a "not found" state and used to answer 200:
  //  - a vertical that is switched off (src/lib/features.ts): the segment
  //    layouts already call notFound(), which cannot set the status;
  //  - any hotel detail URL while the catalogue is closed: /api/hotels/<id>
  //    already answers 404 for every id (see the gate above), so there is no
  //    row behind the page.
  const catalogueOpen = process.env.CATALOG_OPEN === 'true';
  if (HIDDEN_SLUGS.includes(pageSegment)) {return answerNotFound();}
  if (!catalogueOpen && pageSegment === 'hotels' && unlocalizedPath !== '/hotels') {
    return answerNotFound();
  }

  // ✅ Sensitive pages need a session
  const withoutLocale = pathname.replace(/^\/[a-z]{2}(?=\/|$)/, '') || '/';
  if (isProtectedPage(withoutLocale)) {
    const token = await readSession(request);
    if (!token) {
      const locale = pathname.split('/')[1];
      const url = request.nextUrl.clone();
      url.pathname = `/${locale}/auth/signin`;
      url.search = '';
      url.searchParams.set('callbackUrl', pathname);
      return NextResponse.redirect(url);
    }
  }

  // ✅ Security headers
  const response = NextResponse.next();
  response.headers.set('X-Content-Type-Options', 'nosniff');
  // Allow framing from Pi Browser
  response.headers.set('Content-Security-Policy', FRAME_ANCESTORS);
  // The full policy. Report-Only on every host except the Pi Testnet host
  // (va-pied.vercel.app), which enforces it: there the same policy replaces the
  // frame-ancestors-only header above, so framing stays enforced by the same
  // byte-identical rule and `report-uri` still sends violations to
  // /api/csp-report. Mainnet is untouched. See cspHeadersForHost.
  // A nonce per request, so an enforcing policy could name the scripts that are
  // ours. It is emitted in the policy now and nothing is blocked while the policy
  // is Report-Only (SEC-H1).
  const nonce = btoa(crypto.randomUUID());
  const csp = cspHeadersForHost(request.headers.get('host'), nonce);
  for (const [name, value] of Object.entries(csp)) {
    response.headers.set(name, value);
  }
  // Readable by the layout when it needs to stamp the inline bootstrap scripts.
  response.headers.set('x-nonce', nonce);

  return response;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
};
