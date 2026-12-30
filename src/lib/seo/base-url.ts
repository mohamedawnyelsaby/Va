// src/lib/seo/base-url.ts
//
// PI-6: the canonical site URL, derived per request instead of hardcoded.
//
// sitemap.ts, robots.ts and the layout's metadataBase each fell back to
// `https://va-pied.vercel.app` - the testnet deployment - whenever the env var
// was missing. That is the wrong host to advertise to a crawler from mainnet:
// every sitemap entry and every canonical link would point at a different
// deployment than the one serving the page.
//
// Order: the configured canonical URL, then the request's own Host, and an error
// rather than a silent wrong answer when neither is available. The error is a
// build-time case (no env, no request), not a page a visitor can reach.

const LOCAL_HOSTS = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;

function trimTrailingSlash(url: string): string {
  return url.replace(/\/+$/, '');
}

/**
 * The site's canonical base URL for this request.
 *
 * Throws when there is neither a configured URL nor a usable Host: an empty
 * string here would produce `undefined/en/hotels` in a sitemap, which is worse
 * than a loud failure.
 */
export function baseUrlFrom(headers: Headers): string {
  const configured = process.env.NEXTAUTH_URL || process.env.NEXT_PUBLIC_APP_URL;
  if (configured) {return trimTrailingSlash(configured);}

  const host = headers.get('host');
  if (host && !LOCAL_HOSTS.test(host)) {return `https://${host}`;}

  throw new Error(
    'No canonical base URL: set NEXTAUTH_URL (or NEXT_PUBLIC_APP_URL), or call this from a request with a Host header'
  );
}

/** True when the value is a URL the app should advertise. Used by the tests. */
export function isCanonicalUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !LOCAL_HOSTS.test(url.host);
  } catch {
    return false;
  }
}
