// @vitest-environment node
//
// PI-1: the deployed host served a stale copy of itself, and nothing in the
// repository could show what the CDN was caching. The code half is a header rule
// that tells the edge to revalidate; the purge is the owner's, and the smoke
// script (PI-13) is what names a stale URL after a deploy.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const config = readFileSync(join(process.cwd(), 'next.config.mjs'), 'utf8');

describe('cache headers for the crawler-facing files', () => {
  it('revalidates the sitemap and robots.txt', () => {
    for (const source of ['/sitemap.xml', '/robots.txt']) {
      const block = config.slice(config.indexOf(`source: '${source}'`));
      expect(block.length).toBeGreaterThan(0);
      expect(block.slice(0, 400)).toContain('public, max-age=0, must-revalidate');
    }
  });

  it('gives locale pages a short edge cache that revalidates in the background', () => {
    expect(config).toContain('s-maxage=60, stale-while-revalidate=300');
  });

  it('leaves the security headers in place', () => {
    expect(config).toContain("frame-ancestors 'self' https://*.pinet.com");
    expect(config).toContain('Strict-Transport-Security');
  });
});
