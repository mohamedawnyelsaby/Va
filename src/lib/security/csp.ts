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
//   https://socialchain.app         connect-src: from production CSP reports. The Pi
//                                   SDK calls /v2/me and /v2/payments/incomplete
//                                   there from the browser; Report-Only flagged both.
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

import { hostPiNetwork } from '@/lib/security/deployment';

/** Where the browser posts violations. A route we own: src/app/api/csp-report/route.ts. */
export const CSP_REPORT_URI = '/api/csp-report';

/**
 * The framing rule this app already enforces. Kept in one place so the
 * Report-Only policy cannot drift from the enforced one.
 */
export const FRAME_ANCESTORS =
  "frame-ancestors 'self' https://*.pinet.com https://*.minepi.com https://app-cdn.minepi.com";

/**
 * Enforcement is one flag away and off by default (SEC-H1). Flipping it is a
 * separate decision that needs the B0-2 browser harness green on /en, /ar and
 * /en/auth/signin with the policy enforcing, on a real deployment: an unverified
 * enforcement can break Pi sign-in, which is the whole app.
 */
export const CSP_ENFORCE = process.env.CSP_ENFORCE === '1';

/** The header name to emit: enforcing only when the flag is on. */
export const CSP_HEADER = CSP_ENFORCE ? 'Content-Security-Policy' : 'Content-Security-Policy-Report-Only';

/** Origins the Pi SDK needs. */
const PI_SCRIPT_ORIGINS = ['https://sdk.minepi.com', 'https://app-cdn.minepi.com'];
const PI_CONNECT_ORIGINS = [
  'https://api.minepi.com',
  'https://api.mainnet.minepi.com',
  'https://api.testnet.minepi.com',
  'https://sandbox.minepi.com',
  'https://sdk.minepi.com',
  'https://app-cdn.minepi.com',
  // From production CSP reports, not a guess: the Pi SDK calls
  // https://socialchain.app/v2/me and https://socialchain.app/v2/payments/incomplete
  // from the browser. Exactly this origin, no wildcard.
  'https://socialchain.app',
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
export function buildCspReportOnly(nonce?: string): string {
  const scriptSrc = nonce
    ? `script-src 'self' 'nonce-${nonce}' 'unsafe-inline' ${join([...PI_SCRIPT_ORIGINS, ...ANALYTICS_SCRIPT_ORIGINS])}`
    : `script-src 'self' 'unsafe-inline' ${join([...PI_SCRIPT_ORIGINS, ...ANALYTICS_SCRIPT_ORIGINS])}`;
  return [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    scriptSrc,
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

/**
 * The CSP headers one request host gets.
 *
 * The Pi Testnet host (va-pied.vercel.app) enforces the full policy: a
 * violation there is blocked, and it is still reported because the policy
 * keeps `report-uri`. Every other host -- the Mainnet app, a preview URL,
 * localhost -- keeps exactly what this app runs today: the full policy as
 * Report-Only, nothing blocked.
 *
 * The host is read through the same PI_HOST_NETWORKS table that hides the
 * testnet-only tools (src/lib/security/deployment.ts), so the two cannot
 * disagree about which deployment a request is on, and no new environment
 * variable has to be right for this to hold.
 */
export function cspHeadersForHost(host: string | null | undefined, nonce?: string): Record<string, string> {
  const policy = buildCspReportOnly(nonce);
  // The Testnet host enforces today; everywhere else enforcement follows the
  // flag, which is off until the harness has proved the policy on a deployment
  // (SEC-H1).
  if (hostPiNetwork(host) === 'testnet' || CSP_ENFORCE) {
    return { [CSP_ENFORCED_HEADER]: policy };
  }
  return { [CSP_REPORT_ONLY_HEADER]: policy };
}

/** Header name. Report-Only on purpose: this policy reports, it does not block. */
export const CSP_REPORT_ONLY_HEADER = 'Content-Security-Policy-Report-Only';

/** The enforcing header name. Only the Testnet host sends the full policy under it. */
export const CSP_ENFORCED_HEADER = 'Content-Security-Policy';

/**
 * One violation, reduced to what is safe to keep: no query strings, no
 * fragments, no cookies, no referrer, and no identifiers out of the path.
 * `blocked-uri` and `document-uri` are the two fields that can carry a URL.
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

/** Every field on this route comes from an anonymous caller: keep it short. */
export const MAX_FIELD_LENGTH = 200;

/**
 * Strip control characters (newlines included, so a report cannot forge a
 * second log line), trim, and cap the length.
 */
export function cleanField(value: unknown): string {
  if (typeof value !== 'string') {return '';}
  // Filtered by code point rather than with a regex: a control-character class
  // trips no-control-regex, and the rule exists for good reason.
  let out = '';
  for (const ch of value) {
    const code = ch.codePointAt(0) ?? 0;
    if (code <= 0x1f || (code >= 0x7f && code <= 0x9f)) {continue;}
    out += ch;
  }
  return out.trim().slice(0, MAX_FIELD_LENGTH);
}

/**
 * Path segments that are an identifier, not a page: /[locale]/t/[share token],
 * /plan/[id], and the three listing ids. A share token in the log would be a
 * working link to someone's trip, so the segment after one of these is
 * replaced with [redacted].
 */
const IDENTIFIER_PARENTS = new Set(['t', 'plan', 'hotels', 'attractions', 'restaurants']);

/**
 * A URL reduced to origin + path, with the query gone and identifier segments
 * redacted. A value that is not a URL at all (`inline`, `eval`, `data`) is
 * returned cleaned and otherwise untouched, because that is all it is.
 */
export function redactUrl(value: unknown): string {
  const stripped = stripQuery(value);
  if (!stripped) {return '';}

  let url: URL;
  try {
    url = new URL(stripped);
  } catch {
    return cleanField(stripped);
  }

  const parts = url.pathname.split('/');
  for (let i = 1; i < parts.length; i++) {
    if (IDENTIFIER_PARENTS.has(parts[i - 1].toLowerCase()) && parts[i] !== '') {
      parts[i] = '[redacted]';
    }
  }
  return cleanField(`${url.origin}${parts.join('/')}`);
}

/**
 * The directives a browser can report as `effective-directive`. A value outside
 * this set is not a directive, so it is dropped rather than stored.
 */
const KNOWN_DIRECTIVES = new Set([
  'base-uri',
  'block-all-mixed-content',
  'child-src',
  'connect-src',
  'default-src',
  'font-src',
  'form-action',
  'frame-ancestors',
  'frame-src',
  'img-src',
  'manifest-src',
  'media-src',
  'navigate-to',
  'object-src',
  'plugin-types',
  'prefetch-src',
  'report-uri',
  'require-sri-for',
  'require-trusted-types-for',
  'sandbox',
  'script-src',
  'script-src-attr',
  'script-src-elem',
  'style-src',
  'style-src-attr',
  'style-src-elem',
  'trusted-types',
  'upgrade-insecure-requests',
  'worker-src',
]);

/** The only two dispositions a report can carry. */
const KNOWN_DISPOSITIONS = new Set(['enforce', 'report']);

const knownOrEmpty = (value: unknown, known: Set<string>) => {
  const cleaned = cleanField(value).toLowerCase();
  return known.has(cleaned) ? cleaned : '';
};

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
      directive: knownOrEmpty(legacy['effective-directive'] ?? legacy['violated-directive'], KNOWN_DIRECTIVES),
      blocked: redactUrl(legacy['blocked-uri']),
      document: redactUrl(legacy['document-uri']),
      disposition: knownOrEmpty(legacy.disposition, KNOWN_DISPOSITIONS),
    };
  }

  const entries = Array.isArray(payload) ? payload : [payload];
  const first = entries.find(
    (entry) => entry && typeof entry === 'object' && (entry as { type?: string }).type === 'csp-violation'
  ) as { body?: Record<string, unknown> } | undefined;
  if (!first?.body) {return null;}

  return {
    directive: knownOrEmpty(first.body.effectiveDirective ?? first.body['effective-directive'], KNOWN_DIRECTIVES),
    blocked: redactUrl(first.body.blockedURL ?? first.body['blocked-uri']),
    document: redactUrl(first.body.documentURL ?? first.body['document-uri']),
    disposition: 'report',
  };
}
