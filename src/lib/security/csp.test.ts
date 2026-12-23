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
