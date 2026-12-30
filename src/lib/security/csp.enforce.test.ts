// @vitest-environment node
//
// The policy was Report-Only everywhere except the Testnet host, and it had no
// nonce, so an enforcing policy would have had to allow every inline script or
// break the app. This pins the two halves: the nonce is in the policy, and the
// header name follows one flag rather than being decided per host (SEC-H1).
import { describe, it, expect, afterEach, vi } from 'vitest';

const load = async () => {
  // The header name is computed at module load, so each case imports a fresh copy.
  vi.resetModules();
  return import('@/lib/security/csp');
};

afterEach(() => {
  delete process.env.CSP_ENFORCE;
});

describe('every host gets an enforcing policy with a nonce', () => {
  it('carries a nonce, object-src none and base-uri self, as Report-Only by default', async () => {
    delete process.env.CSP_ENFORCE;
    const { cspHeadersForHost, CSP_REPORT_ONLY_HEADER } = await load();

    for (const host of ['va-mainnet.vercel.app', 'va-pied.vercel.app', 'unknown.example']) {
      const headers = cspHeadersForHost(host, 'abc123');
      const policy = headers[CSP_REPORT_ONLY_HEADER] ?? headers['Content-Security-Policy'];
      expect(policy).toBeDefined();
      expect(policy).toContain("'nonce-abc123'");
      expect(policy).toContain("object-src 'none'");
      expect(policy).toContain("base-uri 'self'");
      expect(policy).toContain('report-uri /api/csp-report');
      // frame-ancestors is Pi's exact list and is not touched by this row.
      expect(policy).toContain('https://*.pinet.com');
    }
  });

  it('emits the enforcing header everywhere when the flag is on', async () => {
    process.env.CSP_ENFORCE = '1';
    const { cspHeadersForHost, CSP_HEADER } = await load();

    const headers = cspHeadersForHost('va-mainnet.vercel.app', 'abc123');

    expect(CSP_HEADER).toBe('Content-Security-Policy');
    expect(headers['Content-Security-Policy']).toContain("'nonce-abc123'");
    expect(headers['Content-Security-Policy-Report-Only']).toBeUndefined();
  });
});
