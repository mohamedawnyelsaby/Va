// @vitest-environment node
//
// The one-active-payment index is never applied.
//
// Two holes, both in wiring rather than in the SQL:
//   1. `npm run build` no longer runs scripts/sync-db.mjs at all, so a Vercel
//      production build ships without the index step the script exists for.
//   2. `npm run db:deploy` calls the script, but the script exits early outside
//      a Vercel production build, so the deploy path applies and verifies
//      nothing - which is the path an operator actually uses.
//
// Without the index a booking can hold two active payments, and nothing below
// the database refuses it.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as {
  scripts: Record<string, string>;
};
const sync = readFileSync(join(ROOT, 'scripts/sync-db.mjs'), 'utf8');

describe('the one-active-payment index', () => {
  it('the production build runs the script that applies it', () => {
    const build = pkg.scripts.build ?? '';
    expect(build).toContain('node scripts/sync-db.mjs');
    // After the build, not before: a failed build must not leave the schema
    // ahead of the code that is still serving traffic.
    expect(build.indexOf('next build')).toBeLessThan(build.indexOf('scripts/sync-db.mjs'));
  });

  it('db:deploy applies and verifies the index outside Vercel', () => {
    const deploy = pkg.scripts['db:deploy'] ?? '';
    expect(deploy).toContain('prisma migrate deploy');
    expect(deploy).toContain('node scripts/sync-db.mjs');
    // The script's own guard has to know this is a deliberate, non-Vercel run.
    expect(deploy).toMatch(/--index-only|SYNC_DB_INDEX_ONLY=1/);
  });

  it('the script runs the index step when asked, and keeps the Vercel gate for a build', () => {
    // The guard: an explicit index-only run skips the Vercel production check,
    // a build does not.
    expect(sync).toMatch(/indexOnly/);
    expect(sync).toMatch(/!isVercelProduction\s*&&\s*!indexOnly/);
    // The project gate stays: a build still cannot push a schema for a project
    // it does not own.
    expect(sync).toContain('SYNC_DB_PROJECT');
    expect(sync).toContain('VERCEL_PROJECT_ID');
  });
});
