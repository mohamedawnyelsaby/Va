// @vitest-environment node
//
// PI-7: one decision for every host, including a pinet.com host.
import { describe, it, expect, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { networkForHost, knownHosts } from './host-network';

const ROOT = process.cwd();

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('networkForHost', () => {
  it('resolves the two deployments it always knew', () => {
    expect(networkForHost('va-mainnet.vercel.app')).toBe('mainnet');
    expect(networkForHost('va-pied.vercel.app')).toBe('testnet');
    expect(networkForHost('va-mainnet.vercel.app:443')).toBe('mainnet');
  });

  it('resolves a pinet.com host to the declared default', () => {
    expect(networkForHost('va.pinet.com')).toBe('mainnet');
    vi.stubEnv('PI_DEFAULT_NETWORK', 'testnet');
    expect(networkForHost('va.pinet.com')).toBe('testnet');
  });

  it('returns null for an unknown host rather than guessing', () => {
    expect(networkForHost('example.com')).toBeNull();
    expect(networkForHost(null)).toBeNull();
    expect(networkForHost('')).toBeNull();
  });

  it('takes new hosts from the environment', () => {
    vi.stubEnv('PI_MAINNET_HOSTS', 'va.example.test, www.example.test');
    expect(networkForHost('www.example.test')).toBe('mainnet');
    expect(knownHosts().mainnet).toEqual(['va.example.test', 'www.example.test']);
  });
});

describe('the call sites', () => {
  it('all read the same function', () => {
    for (const path of [
      'src/middleware.ts',
      'src/app/api/health/route.ts',
      'src/lib/security/deployment.ts',
    ]) {
      const text = readFileSync(join(ROOT, path), 'utf8');
      expect(text).toContain('host-network');
    }
  });

  it('the CSP frame list still trusts the Pi app domain', () => {
    const csp = readFileSync(join(ROOT, 'src/lib/security/csp.ts'), 'utf8');
    expect(csp).toContain('https://*.pinet.com');
  });
});
