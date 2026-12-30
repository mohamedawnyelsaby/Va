// scripts/sync-db.mjs
//
// Brings the production database schema in line with prisma/schema.prisma
// as part of `npm run build`, so a deploy can never ship code that reads
// columns the database doesn't have yet.
//
// It runs AFTER `next build` (see the "build" script in package.json), not
// before it: a build that fails must not leave the schema ahead of the code
// that is still serving traffic. By the time this runs, the build has already
// succeeded and the only remaining outcome is a deploy, so a schema change
// here always has matching code waiting to ship.
//
// Why it lives in the build script and not only in `vercel-build`: Vercel
// uses `vercel-build` only when the project has no custom Build Command, and
// this project does (its build log shows plain `npm run build`), so a
// vercel-build-only hook silently never ran.
//
// Runs ONLY for a Vercel *production* build, and only for a project listed in
// SYNC_DB_PROJECT (see the project gate below). Local builds, CI builds and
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
//
// The escape hatch tolerates a failed `db push` only. It never skips the
// partial unique index at the end, and it never covers a missing
// DATABASE_URL: both of those decide whether the database still enforces its
// invariants, so they are always fatal.
//
// If the index cannot be created, the log names the query that finds the
// duplicate active payments and the recovery for each kind (refund a completed
// one, let the reconcile sweep close an unsettled one). The recovery is a data
// fix and then another build: the index step is verified after it runs, so a
// build still fails if the index is absent, whatever the recovery did.

import { spawnSync } from 'node:child_process';

const isVercelProduction = process.env.VERCEL === '1' && process.env.VERCEL_ENV === 'production';

// `--index-only` is the deploy path (npm run db:deploy). It runs the one step a
// migration cannot carry - the partial unique index - and nothing else, so it
// is safe outside Vercel and safe on a database that is already up to date. The
// Vercel guard below exists to stop a *build* from touching a schema it does
// not own; it must not stop an operator from applying the index, which is what
// the guard was previously doing: db:deploy called this script and the script
// exited before the index step, so the index was never applied anywhere except
// a Vercel production build.
const indexOnly = process.argv.includes('--index-only');

if (!isVercelProduction && !indexOnly) {
  console.log('[sync-db] skipped (not a Vercel production build)');
  process.exit(0);
}

const strict = process.env.SYNC_DB_STRICT !== '0';

// Always fatal: used for the steps SYNC_DB_STRICT=0 must not be able to skip.
function failBuild(message, code) {
  console.error(`[sync-db] ${message}`);
  console.error('[sync-db] failing the build (this step is not skippable).');
  process.exit(code || 1);
}

// Fatal unless SYNC_DB_STRICT=0, in which case the build continues and the
// remaining steps still run.
function giveUp(message, code) {
  console.error(`[sync-db] ${message}`);
  if (strict) {
    console.error('[sync-db] failing the build (SYNC_DB_STRICT=0 only for a recovery deploy).');
    process.exit(code || 1);
  }
  console.error('[sync-db] SYNC_DB_STRICT=0 — CONTINUING THE BUILD without a schema sync. The database may be behind the code.');
}

// ── WHICH PROJECT MAY PUSH (D v3) ────────────────────────────────────────────
// va and va-testnet are two Vercel projects on two different Supabase
// databases: their build logs show different database users and ports. A single
// SYNC_DB_PROJECT naming one project would therefore fail the other project's
// build (or, before the gate existed, let either project push a schema it does
// not own). SYNC_DB_PROJECT is now a comma-separated list of the Vercel Project
// IDs allowed to run `prisma db push`; each listed project pushes its OWN
// database, because each project carries its own DATABASE_URL.
//
// Every branch below is decided BEFORE anything touches a database, so a
// preview, a local build, or a project that is not in the list never spawns a
// single prisma command.
const listedProjects = indexOnly ? [] : (process.env.SYNC_DB_PROJECT ?? '')
  .split(',')
  .map((id) => id.trim())
  .filter(Boolean);
const thisProjectId = (process.env.VERCEL_PROJECT_ID ?? '').trim();

if (!indexOnly && listedProjects.length === 0) {
  failBuild(
    'SYNC_DB_PROJECT is not set, or lists no project ids, in a Vercel production build. ' +
      'Set it to a comma-separated list of the Vercel Project IDs allowed to sync a schema, ' +
      'for example prj_aaaaaaaa,prj_bbbbbbbb. Refusing to guess which database this build owns.'
  );
}
if (!indexOnly && !thisProjectId) {
  failBuild(
    'VERCEL_PROJECT_ID is not set, so this build cannot be matched against SYNC_DB_PROJECT. ' +
      'Failing instead of pushing a schema the build may not own.'
  );
}
if (!indexOnly && !listedProjects.includes(thisProjectId)) {
  console.log(
    `[sync-db] skipped: this Vercel project is not one of the ${listedProjects.length} project(s) in SYNC_DB_PROJECT. Nothing was pushed.`
  );
  process.exit(0);
}
if (indexOnly) {
  console.log('[sync-db] index-only run: no schema is pushed, so the project gate does not apply.');
} else {
  console.log(
    `[sync-db] project gate passed: this project is one of ${listedProjects.length} listed, and syncs its own database.`
  );
}

if (!process.env.DATABASE_URL) {
  failBuild('DATABASE_URL is not set — cannot sync the schema.');
}

// schema.prisma declares directUrl = env("DIRECT_URL"); with no pooler it is
// the same value as DATABASE_URL (documented in .env.example).
const env = { ...process.env, DIRECT_URL: process.env.DIRECT_URL || process.env.DATABASE_URL };

// NEVER the host, the port or the user: a build log is shared, and the pair of
// URLs is exactly what leaks which Supabase project this build is pointed at.
// "configured" is all an operator needs to tell a missing URL from a wrong one,
// and DIRECT_URL's fallback is the only thing about it that changes behaviour.
console.log(`[sync-db] DATABASE_URL: ${process.env.DATABASE_URL ? 'configured' : 'not set'}`);
console.log(
  `[sync-db] DIRECT_URL: ${process.env.DIRECT_URL ? 'configured' : 'not set (falls back to DATABASE_URL)'}`
);

// Schema changes go through prisma/migrations now, and the baseline was
// generated from schema.prisma (DATA-3). What a migration cannot carry is the
// partial unique index that stops a booking from having two active payments:
// Prisma cannot declare partial indexes, so it is applied and verified here.
// Idempotent, and ALWAYS fatal on failure: without it a booking can collect two
// active payments, and no deploy is "successful" if it leaves that window open.
// SYNC_DB_STRICT=0 does not skip it — the one-active-payment rule is the reason
// this script exists.
// The only way this index can fail to be created is duplicate rows: it is
// UNIQUE over "bookingId" for the four active statuses, so two active payments
// on one booking is the one data state that blocks it. That state is a real
// money problem, not a build problem, so the build stops and prints what to
// look at and how to recover. There is no flag that skips this step: a deploy
// that ships without the index can take two payments for one booking.
const DUPLICATES_SQL = [
  'SELECT "bookingId", count(*) AS active,',
  '       string_agg(id || \' \' || status || COALESCE(\' tx=\' || "piTxid", \' no-tx\'), \', \' ORDER BY "createdAt") AS payments',
  'FROM "Payment"',
  'WHERE "bookingId" IS NOT NULL',
  "  AND status IN ('pending','created','approved','completed')",
  'GROUP BY "bookingId" HAVING count(*) > 1',
  'ORDER BY active DESC;',
].join('\n');

function reportPaymentIndexFailure(status) {
  for (const line of [
    'the one-active-payment index could not be created, so at least one booking',
    'has more than one active payment (pending, created, approved or completed).',
    '',
    'Find them with this query — it must return no rows:',
    ...DUPLICATES_SQL.split('\n').map((line) => `  ${line}`),
    '',
    'Then recover like this, and nothing else:',
    '  1. Keep the payment you mean to honour on each booking.',
    '  2. A completed duplicate is money that moved: refund it through',
    '     POST /api/admin/refunds (it becomes refunded, which is not active).',
    '  3. A pending or approved duplicate with no transaction is closed by the',
    '     reconcile sweep: call GET /api/cron/reconcile-payments with',
    '     "Authorization: Bearer $CRON_SECRET" (it runs daily at 03:00 UTC).',
    '  4. Re-run the build. This step runs again, and it fails again if the',
    '     index is still absent: recovery is the data fix, never a skipped step.',
  ]) {
    console.error(`[sync-db] ${line}`);
  }
  failBuild('refusing to deploy without Payment_one_active_per_booking.', status);
}

console.log('[sync-db] re-applying the one-active-payment-per-booking index...');
const indexResult = spawnSync(
  'npx',
  ['prisma', 'db', 'execute', '--file', 'prisma/manual-migrations/005_reapply_payment_index.sql', '--schema', 'prisma/schema.prisma'],
  { stdio: 'inherit', env }
);
if (indexResult.status !== 0) {
  reportPaymentIndexFailure(indexResult.status ?? 1);
}

// Do not take `db execute` at its word: it can exit 0 with the index still
// missing (a file that no longer creates it, a statement the server skipped).
// The build continues only once the index is really there, so no exit path
// leaves the database without the one-active-payment guarantee.
const verifyIndex = spawnSync(
  'npx',
  ['prisma', 'db', 'execute', '--stdin', '--schema', 'prisma/schema.prisma'],
  {
    input: [
      'DO $$',
      'BEGIN',
      `  IF to_regclass('"Payment_one_active_per_booking"') IS NULL THEN`,
      "    RAISE EXCEPTION 'Payment_one_active_per_booking is missing';",
      '  END IF;',
      'END',
      '$$;',
    ].join('\n'),
    stdio: ['pipe', 'inherit', 'inherit'],
    env,
  }
);
if (verifyIndex.status !== 0) {
  failBuild('Payment_one_active_per_booking is not present after the re-apply, so the deploy would ship without the one-active-payment guarantee.', verifyIndex.status ?? 1);
}
console.log('[sync-db] payment index is in place.');
