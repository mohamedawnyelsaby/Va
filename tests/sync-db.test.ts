// @vitest-environment node
//
// scripts/sync-db.mjs runs in the production build and re-applies the partial
// unique index that stops a booking from collecting two active payments. It
// runs only for a Vercel project listed in SYNC_DB_PROJECT, and each listed
// project pushes its OWN database.
//
// This test runs the real script against a stub `npx` on PATH. It covers every
// branch of the project gate (in the list, not in the list, unset, blank,
// missing project id, preview, local) and the two things the recovery path must
// do: name the query that finds the offending rows when the index cannot be
// created, and refuse the build when the index is absent afterwards even though
// `db execute` exited 0.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, chmodSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

let dir: string;
let logPath: string;

const VA = 'prj_va0000000000000000000000';
const TESTNET = 'prj_testnet000000000000000000';
const BOTH = `${VA},${TESTNET}`;

const run = (env: Record<string, string> = {}) => {
  const merged: Record<string, string | undefined> = {
    ...process.env,
    VERCEL: '1',
    VERCEL_ENV: 'production',
    DATABASE_URL: 'postgres://user:secret@db.example.com:5432/va',
    VERCEL_PROJECT_ID: VA,
    SYNC_DB_PROJECT: BOTH,
    PATH: `${dir}:${process.env.PATH ?? ''}`,
    NPX_LOG: logPath,
    ...env,
  };
  // An env value of '' means "not set at all", which is what a missing Vercel
  // variable looks like to the script.
  for (const [k, v] of Object.entries(merged)) {
    if (v === '') { delete merged[k]; }
  }
  writeFileSync(logPath, '');
  return spawnSync('node', ['scripts/sync-db.mjs'], { cwd: process.cwd(), encoding: 'utf8', env: merged as NodeJS.ProcessEnv });
};

const spawned = () => readFileSync(logPath, 'utf8');

beforeAll(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'sync-db-'));
  logPath = path.join(dir, 'npx.log');
  writeFileSync(logPath, '');
  // A stub npx: `db push` always succeeds, the index file and the index
  // verification fail only when the test asks them to.
  writeFileSync(
    path.join(dir, 'npx'),
    [
      '#!/bin/sh',
      'echo "$*" >> "$NPX_LOG"',
      'case "$*" in',
      '  *"db push"*) exit 0 ;;',
      '  *"--file"*) exit ${INDEX_FILE_RC:-0} ;;',
      '  *"--stdin"*) cat > /dev/null; exit ${INDEX_VERIFY_RC:-0} ;;',
      'esac',
      'exit 0',
      '',
    ].join('\n')
  );
  chmodSync(path.join(dir, 'npx'), 0o755);
});

afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe('scripts/sync-db.mjs — the project gate', () => {
  it('applies the payment index when this project is in SYNC_DB_PROJECT', () => {
    const res = run();

    expect(res.status).toBe(0);
    expect(spawned()).toContain('005_reapply_payment_index.sql');
    expect(res.stdout).toContain('project gate passed');
  });

  it('accepts a list with spaces and empty entries around the ids', () => {
    const res = run({ SYNC_DB_PROJECT: ` ${TESTNET} , , ${VA} ,` });

    expect(res.status).toBe(0);
    expect(spawned()).toContain('005_reapply_payment_index.sql');
  });

  it('does not touch the database from a project that is not in the list', () => {
    const res = run({ SYNC_DB_PROJECT: TESTNET });

    expect(res.status).toBe(0);
    expect(spawned()).toBe('');
    expect(res.stdout).toContain('not one of the 1 project(s) in SYNC_DB_PROJECT');
    expect(res.stdout).not.toContain('payment index is in place');
  });

  it('fails the build loudly when SYNC_DB_PROJECT is not set', () => {
    const res = run({ SYNC_DB_PROJECT: '' });

    expect(res.status).not.toBe(0);
    expect(res.stderr).toContain('SYNC_DB_PROJECT is not set');
    expect(spawned()).toBe('');
  });

  it('treats a blank SYNC_DB_PROJECT as not set', () => {
    const res = run({ SYNC_DB_PROJECT: ' , , ' });

    expect(res.status).not.toBe(0);
    expect(res.stderr).toContain('SYNC_DB_PROJECT is not set');
    expect(spawned()).toBe('');
  });

  it('fails the build when VERCEL_PROJECT_ID is missing, instead of skipping', () => {
    const res = run({ VERCEL_PROJECT_ID: '' });

    expect(res.status).not.toBe(0);
    expect(res.stderr).toContain('VERCEL_PROJECT_ID is not set');
    expect(spawned()).toBe('');
  });

  it('skips a preview build before the gate, with nothing configured', () => {
    const res = run({ VERCEL_ENV: 'preview', SYNC_DB_PROJECT: '', VERCEL_PROJECT_ID: '' });

    expect(res.status).toBe(0);
    expect(res.stdout).toContain('skipped (not a Vercel production build)');
    expect(spawned()).toBe('');
  });

  it('skips a local build before the gate, with nothing configured', () => {
    const res = run({ VERCEL: '', SYNC_DB_PROJECT: '', VERCEL_PROJECT_ID: '' });

    expect(res.status).toBe(0);
    expect(res.stdout).toContain('skipped (not a Vercel production build)');
    expect(spawned()).toBe('');
  });

  it('never prints the database host, the port or the user', () => {
    const res = run();

    expect(res.status).toBe(0);
    expect(res.stdout).toContain('DATABASE_URL: configured');
    expect(res.stdout).not.toContain('db.example.com');
    expect(res.stdout).not.toContain('5432');
    expect(res.stdout).not.toContain('user');
  });
});

describe('scripts/sync-db.mjs — the payment index step', () => {
  it('names the query that finds duplicate active payments and how to recover', () => {
    const res = run({ INDEX_FILE_RC: '1' });

    expect(res.status).not.toBe(0);
    expect(res.stderr).toContain('FROM "Payment"');
    expect(res.stderr).toContain("status IN ('pending','created','approved','completed')");
    expect(res.stderr).toContain('HAVING count(*) > 1');
    expect(res.stderr).toContain('POST /api/admin/refunds');
    expect(res.stderr).toContain('GET /api/cron/reconcile-payments');
    expect(res.stderr).toContain('never a skipped step');
    expect(res.stdout).not.toContain('payment index is in place');
  });

  it('fails the build when the index is absent even though db execute exited 0', () => {
    const res = run({ INDEX_FILE_RC: '0', INDEX_VERIFY_RC: '1' });

    expect(res.status).not.toBe(0);
    expect(res.stderr).toContain('not present after the re-apply');
    expect(res.stdout).not.toContain('payment index is in place');
    const log = spawned();
    expect(log).toContain('db execute --file prisma/manual-migrations/005_reapply_payment_index.sql');
    expect(log).toContain('db execute --stdin');
  });

  it('lets the build continue only when the index is really there', () => {
    const res = run({ INDEX_FILE_RC: '0', INDEX_VERIFY_RC: '0' });

    expect(res.status).toBe(0);
    expect(res.stdout).toContain('payment index is in place');
  });
});

describe('the build does not push the schema', () => {
  it('the build does not push the schema', () => {
    const pkg = JSON.parse(readFileSync(path.join(process.cwd(), 'package.json'), 'utf8')) as {
      scripts: Record<string, string>;
    };

    // A build that pushes the schema is a build that can change production on a
    // deploy nobody reviewed. Schema changes go through migrations (DATA-3).
    //
    // Assertion moved: this used to read `not.toContain('sync-db')`, which was
    // the only way to say "the build does not push a schema" while the script
    // still pushed one. The script no longer runs `prisma db push` at all - it
    // applies and verifies the partial index a migration cannot carry - so the
    // thing to forbid is the schema push itself, and the thing to require is
    // that the build applies the index. The old form was satisfied by never
    // running the script, which is how the index came to be applied nowhere.
    const sync = readFileSync(path.join(process.cwd(), 'scripts/sync-db.mjs'), 'utf8');
    expect(sync).not.toMatch(/'db',\s*'push'/);
    expect(pkg.scripts.build).toContain('prisma generate');
    expect(pkg.scripts.build).toContain('next build');
    expect(pkg.scripts.build).toContain('node scripts/sync-db.mjs');
    // The deploy applies the migrations and then the partial index a migration
    // cannot carry; chained, so a failed index step fails the deploy. The
    // index-only run is what makes that step run outside a Vercel build.
    expect(pkg.scripts['db:deploy']).toBe('prisma migrate deploy && node scripts/sync-db.mjs --index-only');

    // And the script itself no longer pushes anything: it verifies the partial
    // index that prisma cannot declare, and that is all it does.
    const script = readFileSync(path.join(process.cwd(), 'scripts', 'sync-db.mjs'), 'utf8');
    expect(script).not.toMatch(/['"]db['"]\s*,\s*['"]push['"]/);
    expect(script).toContain('005_reapply_payment_index.sql');
  });
});
