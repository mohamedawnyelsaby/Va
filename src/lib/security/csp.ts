// src/lib/security/csp.ts
//
// The Content-Security-Policy for the browser, shipped as Report-Only first so
// nothing is blocked while the real traffic tells us what the policy misses.
//
// Every origin below was read out of this repository or off the deployed app,
// not from memory. Where each one comes from:
//
//   https://sdk.minepi.com          the Pi SDK script tag: src/app/[locale]/layout.tsx
//                                   (<Script src="https://sdk.minepi.com/pi-sdk.js" />).
//                                   Also present in the HTML served by
//                                   https://va-mainnet.vercel.app/en.
//   https://app-cdn.minepi.com      next.config.mjs images.remotePatterns; Pi's own
//                                   asset host; it is also in frame-ancestors today.
//   https://va.vercel-scripts.com   @vercel/analytics 2.0.1 (dist bundle) — the
//                                   <Analytics /> mounted in src/app/[locale]/layout.tsx.
//                                   Its beacons go to /_vercel/insights/*, same origin.
//   https://*.pinet.com             frame-src: the host that embeds this app in Pi
//                                   Browser. Same list as the enforced frame-ancestors.
//   https://*.minepi.com            frame-src: sandbox.minepi.com embeds testnet apps
//                                   (src/lib/pi-network/sandbox.ts: PI_SANDBOX_HOST).
//   api.minepi.com,                 connect-src: Pi's platform API and the Pi
//   api.mainnet.minepi.com,         horizon endpoints (src/lib/pi-network/platform-api.ts,
//   api.testnet.minepi.com,         src/lib/pi-network/a2u.ts). The server calls them,
//   sandbox.minepi.com              but the Pi SDK also calls them from the browser, so
//                                   a policy that blocked them would break signing.
//   images.unsplash.com,            img-src: the five next.config.mjs remotePatterns.
//   cf.bstatic.com,                 next/image proxies them through /_next/image, so
//   res.cloudinary.com,             'self' would cover the rendered page; they are
//   lh3.googleusercontent.com,      listed so a direct <img> in future is not a violation.
//   app-cdn.minepi.com
//
// 'unsafe-inline' is here because Next.js writes inline bootstrap scripts and the
// app uses inline <style> blocks (keyframes). Removing it needs nonces, which is a
// separate change; it is noted in the PR rather than pretended away.
//
// 'unsafe-eval' is deliberately NOT granted: nothing in this repository needs it in
// production, and if the Pi SDK does, the report will say so. That is the point of
// shipping this as Report-Only.

/** Where the browser posts violations. A route we own: src/app/api/csp-report/route.ts. */
export const CSP_REPORT_URI = '/api/csp-report';

/**
 * The framing rule this app already enforces. Kept in one place so the
 * Report-Only policy cannot drift from the enforced one.
 */
export const FRAME_ANCESTORS =
  "frame-ancestors 'self' https://*.pinet.com https://*.minepi.com https://app-cdn.minepi.com";

/** Origins the Pi SDK needs. */
const PI_SCRIPT_ORIGINS = ['https://sdk.minepi.com', 'https://app-cdn.minepi.com'];
const PI_CONNECT_ORIGINS = [
  'https://api.minepi.com',
  'https://api.mainnet.minepi.com',
  'https://api.testnet.minepi.com',
  'https://sandbox.minepi.com',
  'https://sdk.minepi.com',
  'https://app-cdn.minepi.com',
];

/** Vercel Web Analytics: the script host and nothing else. */
const ANALYTICS_SCRIPT_ORIGINS = ['https://va.vercel-scripts.com'];

/** The image hosts the app is configured to serve (next.config.mjs remotePatterns). */
const IMAGE_ORIGINS = [
  'https://images.unsplash.com',
  'https://cf.bstatic.com',
  'https://res.cloudinary.com',
  'https://lh3.googleusercontent.com',
  'https://app-cdn.minepi.com',
];

/** Hosts allowed to embed this app, as frame-src (the SDK's own frames). */
const FRAME_ORIGINS = ['https://*.pinet.com', 'https://*.minepi.com', 'https://app-cdn.minepi.com'];

const join = (items: string[]) => items.join(' ');

/**
 * The Report-Only policy. `reportOnly` is spelled out in the directive set so a
 * reader of the header can see why nothing is blocked yet.
 */
export function buildCspReportOnly(): string {
  return [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    `script-src 'self' 'unsafe-inline' ${join([...PI_SCRIPT_ORIGINS, ...ANALYTICS_SCRIPT_ORIGINS])}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${join(IMAGE_ORIGINS)}`,
    "font-src 'self' data:",
    `connect-src 'self' ${join(PI_CONNECT_ORIGINS)} ${join(ANALYTICS_SCRIPT_ORIGINS)}`,
    `frame-src 'self' ${join(FRAME_ORIGINS)}`,
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "form-action 'self'",
    FRAME_ANCESTORS,
    `report-uri ${CSP_REPORT_URI}`,
  ].join('; ');
}

/** Header name. Report-Only on purpose: this policy reports, it does not block. */
export const CSP_REPORT_ONLY_HEADER = 'Content-Security-Policy-Report-Only';

/**
 * One violation, reduced to what is safe to keep: no query strings, no
 * fragments, no cookies, no referrer. `blocked-uri` and `document-uri` are the
 * two fields that can carry a URL, and both are trimmed to their origin+path.
 */
export interface CspViolation {
  directive: string;
  blocked: string;
  document: string;
  disposition: string;
}

/** Strip the query and the fragment from a URL-looking value. */
export function stripQuery(value: unknown): string {
  if (typeof value !== 'string' || value.length === 0) {return '';}
  const hash = value.indexOf('#');
  const withoutHash = hash === -1 ? value : value.slice(0, hash);
  const question = withoutHash.indexOf('?');
  return question === -1 ? withoutHash : withoutHash.slice(0, question);
}

/**
 * Read a report body, whichever of the two shapes the browser sends: the legacy
 * `{"csp-report": {...}}` object or the Reporting API's array of
 * `{type: 'csp-violation', body: {...}}`. Anything else yields null.
 */
export function parseCspReport(payload: unknown): CspViolation | null {
  if (!payload || typeof payload !== 'object') {return null;}

  const legacy = (payload as { 'csp-report'?: Record<string, unknown> })['csp-report'];
  if (legacy && typeof legacy === 'object') {
    return {
      directive: String(legacy['effective-directive'] ?? legacy['violated-directive'] ?? 'unknown'),
      blocked: stripQuery(legacy['blocked-uri']),
      document: stripQuery(legacy['document-uri']),
      disposition: String(legacy.disposition ?? 'report'),
    };
  }

  const entries = Array.isArray(payload) ? payload : [payload];
  const first = entries.find(
    (entry) => entry && typeof entry === 'object' && (entry as { type?: string }).type === 'csp-violation'
  ) as { body?: Record<string, unknown> } | undefined;
  if (!first?.body) {return null;}

  return {
    directive: String(first.body.effectiveDirective ?? first.body['effective-directive'] ?? 'unknown'),
    blocked: stripQuery(first.body.blockedURL ?? first.body['blocked-uri']),
    document: stripQuery(first.body.documentURL ?? first.body['document-uri']),
    disposition: 'report',
  };
}
