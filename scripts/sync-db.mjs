// scripts/sync-db.mjs
//
// Brings the production database schema in line with prisma/schema.prisma
// as part of `npm run build`, so a deploy can never ship code that reads
// columns the database doesn't have yet.
//
// Why it lives in the build script and not only in `vercel-build`: Vercel
// uses `vercel-build` only when the project has no custom Build Command, and
// this project does (its build log shows plain `npm run build`), so a
// vercel-build-only hook silently never ran.
//
// Runs ONLY for a Vercel *production* build. Local builds, CI builds and
// preview deployments skip it (previews may share the production DATABASE_URL
// and must never alter its schema).
//
// Safe by design: `prisma db push` applies additive changes (new nullable
// columns, new tables) on its own, and in a non-interactive environment it
// REFUSES anything that would lose data ("Push cancelled") instead of
// applying it. Deliberately no --accept-data-loss.
//
// A failed sync FAILS the build. Shipping code that reads columns the database
// does not have turns every payment, refund and cron path into a 500, and
// nothing downstream notices: /api/health used to answer "healthy" on an empty
// database. SYNC_DB_STRICT=0 is the deliberate escape hatch for a one-off
// recovery deploy; it must not be set in the project's normal env.

import { spawnSync } from 'node:child_process';

const isVercelProduction = process.env.VERCEL === '1' && process.env.VERCEL_ENV === 'production';

if (!isVercelProduction) {
  console.log('[sync-db] skipped (not a Vercel production build)');
  process.exit(0);
}

const strict = process.env.SYNC_DB_STRICT !== '0';
function giveUp(message, code) {
  console.error(`[sync-db] ${message}`);
  if (strict) {
    console.error('[sync-db] failing the build (SYNC_DB_STRICT=0 only for a recovery deploy).');
    process.exit(code || 1);
  }
  console.error('[sync-db] SYNC_DB_STRICT=0 — CONTINUING THE BUILD without a schema sync. The database may be behind the code.');
  process.exit(0);
}

if (!process.env.DATABASE_URL) {
  giveUp('DATABASE_URL is not set — cannot sync the schema.');
}

// schema.prisma declares directUrl = env("DIRECT_URL"); with no pooler it is
// the same value as DATABASE_URL (documented in .env.example).
const env = { ...process.env, DIRECT_URL: process.env.DIRECT_URL || process.env.DATABASE_URL };

// Host / port / user only — NEVER the password. When a sync fails because
// one of the two URLs points at the wrong project or region, this is what
// makes the build log enough to see which one.
function describe(name, value) {
  if (!value) {return `${name}: (not set)`;}
  try {
    const u = new URL(value);
    return `${name}: host=${u.hostname} port=${u.port || '(default)'} user=${decodeURIComponent(u.username)}`;
  } catch {
    return `${name}: (not a valid URL)`;
  }
}
console.log('[sync-db]', describe('DATABASE_URL', process.env.DATABASE_URL));
console.log('[sync-db]', describe('DIRECT_URL (used for the sync)', env.DIRECT_URL));

console.log('[sync-db] syncing database schema (prisma db push, no data-loss flag)...');
const result = spawnSync('npx', ['prisma', 'db', 'push', '--skip-generate'], { stdio: 'inherit', env });

if (result.status !== 0) {
  giveUp('schema sync failed.', result.status ?? 1);
}
console.log('[sync-db] schema is in sync.');

// `db push` knows nothing about the partial unique index that stops a booking
// from having two active payments (Prisma cannot declare partial indexes), and
// may drop it. Put it back. Idempotent; a failure is loud but never blocks a
// deploy (set SYNC_DB_STRICT=1 to make it fatal).
console.log('[sync-db] re-applying the one-active-payment-per-booking index...');
const indexResult = spawnSync(
  'npx',
  ['prisma', 'db', 'execute', '--file', 'prisma/manual-migrations/005_reapply_payment_index.sql', '--schema', 'prisma/schema.prisma'],
  { stdio: 'inherit', env }
);
if (indexResult.status !== 0) {
  giveUp('could not (re)create Payment_one_active_per_booking. Duplicate active payments may already exist: see 004_payment_hardening.sql.', indexResult.status ?? 1);
}
console.log('[sync-db] payment index is in place.');
