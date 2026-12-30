// @vitest-environment node
//
// PI-6: the canonical base URL never falls back to the testnet deployment.
//
// sitemap.ts, robots.ts and the layout's metadataBase each hardcoded
// `https://va-pied.vercel.app` as the fallback, so a mainnet page advertised the
// other network's host whenever the env var was missing.
import { describe, it, expect, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { baseUrlFrom, isCanonicalUrl } from './base-url';

// The sitemap reads the request headers; outside a request scope Next throws.
vi.mock('next/headers', () => ({
  headers: async () => new Headers({ host: 'va-mainnet.vercel.app' }),
}));

const ROOT = process.cwd();
const headersWith = (host: string | null) => new Headers(host ? { host } : {});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('baseUrlFrom', () => {
  it('uses the configured canonical URL and trims a trailing slash', () => {
    vi.stubEnv('NEXTAUTH_URL', 'https://va-mainnet.vercel.app/');
    expect(baseUrlFrom(headersWith(null))).toBe('https://va-mainnet.vercel.app');
  });

  it('falls back to the request host, never to the testnet host', () => {
    vi.stubEnv('NEXTAUTH_URL', '');
    vi.stubEnv('NEXT_PUBLIC_APP_URL', '');
    expect(baseUrlFrom(headersWith('va-mainnet.vercel.app'))).toBe('https://va-mainnet.vercel.app');
  });

  it('throws when there is no env and no host', () => {
    vi.stubEnv('NEXTAUTH_URL', '');
    vi.stubEnv('NEXT_PUBLIC_APP_URL', '');
    expect(() => baseUrlFrom(headersWith(null))).toThrow(/No canonical base URL/);
  });

  it('refuses a localhost host, which is not a canonical address', () => {
    vi.stubEnv('NEXTAUTH_URL', '');
    vi.stubEnv('NEXT_PUBLIC_APP_URL', '');
    expect(() => baseUrlFrom(headersWith('localhost:3000'))).toThrow(/No canonical base URL/);
  });
});

describe('the three call sites', () => {
  it('contain no testnet host', () => {
    for (const path of ['src/app/sitemap.ts', 'src/app/robots.ts', 'src/app/[locale]/layout.tsx']) {
      const text = readFileSync(join(ROOT, path), 'utf8');
      expect(text).not.toContain('va-pied');
      expect(text).toContain('baseUrlFrom');
    }
  });

  it('every sitemap URL starts with the derived base', async () => {
    vi.stubEnv('NEXTAUTH_URL', 'https://va-mainnet.vercel.app');
    const { default: sitemap } = await import('@/app/sitemap');
    const entries = await sitemap();
    expect(entries.length).toBeGreaterThan(0);
    for (const entry of entries) {
      expect(entry.url.startsWith('https://va-mainnet.vercel.app')).toBe(true);
    }
  });
});

describe('isCanonicalUrl', () => {
  it('accepts an https host and rejects localhost or garbage', () => {
    expect(isCanonicalUrl('https://va-mainnet.vercel.app')).toBe(true);
    expect(isCanonicalUrl('http://va-mainnet.vercel.app')).toBe(false);
    expect(isCanonicalUrl('http://localhost:3000')).toBe(false);
    expect(isCanonicalUrl('not a url')).toBe(false);
  });
});
