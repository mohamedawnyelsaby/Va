// @vitest-environment node
//
// FE-22: the A2U test page shipped to production.
//
// `/[locale]/dev/a2u-test` was a UI for exercising the A2U escrow path. The API
// route behind it is testnet-gated in src/lib/security/deployment.ts and stays;
// the page is gone, and the middleware's 404 gate on mainnet stays as the second
// layer for anything that adds a /dev/ route later.
import { describe, it, expect } from 'vitest';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();

function routeFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {routeFiles(path, out);}
    else if (entry === 'page.tsx' || entry === 'route.ts') {out.push(path);}
  }
  return out;
}

describe('the A2U test page', () => {
  it('is not in the build', () => {
    expect(existsSync(join(ROOT, 'src/app/[locale]/dev/a2u-test/page.tsx'))).toBe(false);
    expect(existsSync(join(ROOT, 'src/app/[locale]/dev'))).toBe(false);
  });

  it('leaves no page route under /dev/', () => {
    const offenders = routeFiles(join(ROOT, 'src/app')).filter(
      (file) => file.includes('/dev/') && file.endsWith('page.tsx')
    );
    expect(offenders).toEqual([]);
  });

  it('keeps the API route and its gate', () => {
    expect(existsSync(join(ROOT, 'src/app/api/dev/a2u-test/route.ts'))).toBe(true);
    const middleware = require('node:fs').readFileSync(join(ROOT, 'src/middleware.ts'), 'utf8');
    expect(middleware).toContain('/dev/a2u-test');
    expect(middleware).toContain("=== 'mainnet'");
  });
});
