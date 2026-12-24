// @vitest-environment node
//
// Phase 2, item 1: the Content-Security-Policy ships as Report-Only first.
//
// These tests pin the three things that could go wrong quietly:
//   1. the policy names every origin the app really loads (Pi SDK, the
//      pinet.com frame, Vercel Analytics, the image hosts) — an origin dropped
//      here would surface later as a blocked payment;
//   2. the framing rule in the Report-Only policy is byte-identical to the one
//      the app already enforces, so the two cannot drift;
//   3. a violation report never keeps a query string, which is where a search
//      term or a share token would be.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';
import {
  CSP_REPORT_ONLY_HEADER,
  CSP_REPORT_URI,
  FRAME_ANCESTORS,
  buildCspReportOnly,
  parseCspReport,
  stripQuery,
} from '@/lib/security/csp';

const policy = buildCspReportOnly();
const directive = (name: string) =>
  policy.split('; ').find((part) => part === name || part.startsWith(`${name} `)) ?? '';

describe('the report-only policy covers what the app loads', () => {
  it('defaults to self and blocks objects and base-uri tricks', () => {
    expect(directive('default-src')).toBe("default-src 'self'");
    expect(directive('object-src')).toBe("object-src 'none'");
    expect(directive('base-uri')).toBe("base-uri 'self'");
  });

  it('allows the Pi SDK script and its CDN', () => {
    expect(directive('script-src')).toContain('https://sdk.minepi.com');
    expect(directive('script-src')).toContain('https://app-cdn.minepi.com');
    // Next.js writes inline bootstrap scripts; without this the policy would
    // report every page load.
    expect(directive('script-src')).toContain("'unsafe-inline'");
  });

  it('allows Vercel Analytics, which the layout mounts', () => {
    expect(directive('script-src')).toContain('https://va.vercel-scripts.com');
    expect(directive('connect-src')).toContain('https://va.vercel-scripts.com');
  });

  it('allows the Pi platform API from the browser, where the SDK calls it', () => {
    for (const origin of [
      'https://api.minepi.com',
      'https://api.mainnet.minepi.com',
      'https://api.testnet.minepi.com',
      'https://sandbox.minepi.com',
    ]) {
      expect(directive('connect-src')).toContain(origin);
    }
  });

  it('allows the pinet.com frame, and the sandbox that embeds testnet apps', () => {
    expect(directive('frame-src')).toContain('https://*.pinet.com');
    expect(directive('frame-src')).toContain('https://*.minepi.com');
  });

  it('allows every image host configured in next.config.mjs', () => {
    const config = readFileSync(path.join(process.cwd(), 'next.config.mjs'), 'utf8');
    const hosts = [...config.matchAll(/hostname:\s*'([^']+)'/g)].map((m) => m[1]);
    expect(hosts.length).toBeGreaterThan(0);
    for (const host of hosts) {
      expect(directive('img-src'), `img-src is missing ${host}`).toContain(`https://${host}`);
    }
  });

  it('does not grant unsafe-eval: nothing in the repo needs it in production', () => {
    expect(policy).not.toContain("'unsafe-eval'");
  });

  it('reports to our own endpoint', () => {
    expect(directive('report-uri')).toBe(`report-uri ${CSP_REPORT_URI}`);
  });
});

describe('the framing rule cannot drift from the enforced one', () => {
  it('is the same string the middleware and next.config.mjs enforce', () => {
    const enforced =
      "frame-ancestors 'self' https://*.pinet.com https://*.minepi.com https://app-cdn.minepi.com";
    expect(FRAME_ANCESTORS).toBe(enforced);
    expect(policy).toContain(enforced);

    const middleware = readFileSync(path.join(process.cwd(), 'src/middleware.ts'), 'utf8');
    expect(middleware).toContain("response.headers.set('Content-Security-Policy', FRAME_ANCESTORS)");

    const config = readFileSync(path.join(process.cwd(), 'next.config.mjs'), 'utf8');
    expect(config).toContain(enforced);
  });

  it('ships under the Report-Only header name, so nothing is blocked', () => {
    expect(CSP_REPORT_ONLY_HEADER).toBe('Content-Security-Policy-Report-Only');
  });
});

describe('a violation report keeps no query string', () => {
  it('strips the query and the fragment', () => {
    expect(stripQuery('https://va.pi/en/search?q=paris&token=abc')).toBe('https://va.pi/en/search');
    expect(stripQuery('https://va.pi/en/t/secret-token#frag')).toBe('https://va.pi/en/t/secret-token');
    expect(stripQuery('')).toBe('');
    expect(stripQuery(undefined)).toBe('');
  });

  it('reads the legacy { "csp-report": ... } shape', () => {
    const report = parseCspReport({
      'csp-report': {
        'effective-directive': 'script-src',
        'blocked-uri': 'https://evil.example/x.js?token=SECRET',
        'document-uri': 'https://va.pi/en/search?q=cairo',
        disposition: 'report',
      },
    });
    expect(report).toEqual({
      directive: 'script-src',
      blocked: 'https://evil.example/x.js',
      document: 'https://va.pi/en/search',
      disposition: 'report',
    });
  });

  it('reads the Reporting API array shape', () => {
    const report = parseCspReport([
      { type: 'csp-violation', body: { effectiveDirective: 'img-src', blockedURL: 'https://evil.example/a.png?x=1', documentURL: 'https://va.pi/ar?y=2' } },
    ]);
    expect(report?.directive).toBe('img-src');
    expect(report?.blocked).toBe('https://evil.example/a.png');
    expect(report?.document).toBe('https://va.pi/ar');
  });

  it('returns null for anything that is not a report', () => {
    expect(parseCspReport(null)).toBeNull();
    expect(parseCspReport('a string')).toBeNull();
    expect(parseCspReport({ hello: 'world' })).toBeNull();
    expect(parseCspReport([{ type: 'other' }])).toBeNull();
  });
});

describe('a violation report never carries an identifier out of the path', () => {
  const report = (document: string, blocked = 'https://evil.example/x.js') =>
    parseCspReport({
      'csp-report': {
        'effective-directive': 'script-src',
        'blocked-uri': blocked,
        'document-uri': document,
        disposition: 'report',
      },
    });

  it('redacts the share token in /[locale]/t/[token]', () => {
    const r = report('https://va.pi/ar/t/AbC123SecretToken');
    expect(r?.document).toBe('https://va.pi/ar/t/[redacted]');
    expect(r?.document).not.toContain('AbC123SecretToken');
  });

  it('redacts a plan id, a hotel, an attraction and a restaurant id', () => {
    expect(report('https://va.pi/en/plan/ckxyz123')?.document).toBe('https://va.pi/en/plan/[redacted]');
    expect(report('https://va.pi/en/hotels/h1')?.document).toBe('https://va.pi/en/hotels/[redacted]');
    expect(report('https://va.pi/en/attractions/a1')?.document).toBe('https://va.pi/en/attractions/[redacted]');
    expect(report('https://va.pi/en/restaurants/r1')?.document).toBe('https://va.pi/en/restaurants/[redacted]');
  });

  it('redacts it in the blocked URL too, and drops the query', () => {
    const r = report('https://va.pi/en/search?q=cairo', 'https://va.pi/ar/t/TokenInBlocked?x=1');
    expect(r?.blocked).toBe('https://va.pi/ar/t/[redacted]');
    expect(r?.document).toBe('https://va.pi/en/search');
  });

  it('redacts in the Reporting API array shape too, in both fields', () => {
    const r = parseCspReport([
      {
        type: 'csp-violation',
        body: {
          effectiveDirective: 'script-src',
          blockedURL: 'https://va.pi/ar/t/BlockedToken',
          documentURL: 'https://va.pi/en/plan/PlanId123',
        },
      },
    ]);
    expect(r?.document).toBe('https://va.pi/en/plan/[redacted]');
    expect(r?.blocked).toBe('https://va.pi/ar/t/[redacted]');
    expect(JSON.stringify(r)).not.toContain('BlockedToken');
    expect(JSON.stringify(r)).not.toContain('PlanId123');
  });

  it('redacts the id in the API routes that mirror the pages', () => {
    expect(report('https://va.pi/api/hotels/h1')?.document).toBe('https://va.pi/api/hotels/[redacted]');
    expect(report('https://va.pi/api/attractions/a1')?.document).toBe('https://va.pi/api/attractions/[redacted]');
    expect(report('https://va.pi/api/restaurants/r1')?.document).toBe('https://va.pi/api/restaurants/[redacted]');
    expect(report('https://va.pi/api/plan/p1')?.document).toBe('https://va.pi/api/plan/[redacted]');
    expect(report('https://va.pi/api/plan/p1/edit')?.document).toBe('https://va.pi/api/plan/[redacted]/edit');
  });

  it('leaves ordinary pages and non-URL values alone', () => {
    expect(report('https://va.pi/ar/settings')?.document).toBe('https://va.pi/ar/settings');
    expect(report('https://va.pi/ar/hotels')?.document).toBe('https://va.pi/ar/hotels');
    expect(report('https://va.pi/en', 'inline')?.blocked).toBe('inline');
    expect(report('https://va.pi/en', 'eval')?.blocked).toBe('eval');
  });
});

describe('the route stores only values it recognises', () => {
  const build = (over: Record<string, unknown>) =>
    parseCspReport({ 'csp-report': { 'document-uri': 'https://va.pi/en', ...over } });

  it('drops a directive it does not know', () => {
    expect(build({ 'effective-directive': 'made-up-directive' })?.directive).toBe('');
    expect(build({ 'effective-directive': 'script-src' })?.directive).toBe('script-src');
  });

  it('drops a disposition outside enforce/report', () => {
    expect(build({ disposition: 'report' })?.disposition).toBe('report');
    expect(build({ disposition: 'enforce' })?.disposition).toBe('enforce');
    expect(build({ disposition: 'please-log-this' })?.disposition).toBe('');
  });

  it('strips control characters and newlines from every field', () => {
    const r = parseCspReport({
      'csp-report': {
        'effective-directive': 'script-src',
        'blocked-uri': 'https://evil.example/x.js\nInjected: line',
        'document-uri': 'https://va.pi/ar\u0000/search',
        disposition: 'report',
      },
    });
    expect(r?.blocked).not.toContain('\n');
    expect(r?.document).not.toContain('\u0000');
    // URL serialisation percent-encodes the space; what matters is that the
    // newline is gone and the value cannot start a second log line.
    expect(r?.blocked).toBe('https://evil.example/x.jsInjected:%20line');
  });

  it('caps every field at 200 characters', () => {
    const long = `https://evil.example/${'a'.repeat(500)}`;
    const r = parseCspReport({
      'csp-report': { 'effective-directive': 'img-src', 'blocked-uri': long, 'document-uri': long, disposition: 'report' },
    });
    expect(r?.blocked.length).toBeLessThanOrEqual(200);
    expect(r?.document.length).toBeLessThanOrEqual(200);
  });
});

// Production reports are the evidence for this origin, not a guess: the Pi SDK
// called https://socialchain.app/v2/me and https://socialchain.app/v2/payments/incomplete
// from the browser, and Report-Only flagged both under connect-src.
describe('connect-src names socialchain.app and nothing more', () => {
  it('allows https://socialchain.app from the browser', () => {
    expect(directive('connect-src')).toContain('https://socialchain.app');
  });

  it('adds exactly that origin: no wildcard, and no other directive', () => {
    expect(directive('connect-src')).not.toContain('*socialchain');
    for (const name of [
      'default-src',
      'script-src',
      'style-src',
      'img-src',
      'font-src',
      'frame-src',
      'form-action',
      'manifest-src',
      'worker-src',
    ]) {
      expect(directive(name)).not.toContain('socialchain.app');
    }
  });
});
