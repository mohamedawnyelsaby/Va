// @vitest-environment node
//
// scripts/sync-db.mjs runs in the production build and re-applies the partial
// unique index that stops a booking from collecting two active payments. This
// test runs the real script against a stub `npx` on PATH and checks the two
// things the recovery path must do: name the query that finds the offending
// rows when the index cannot be created, and refuse the build when the index
// is absent afterwards even though `db execute` exited 0.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, chmodSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

let dir: string;
let logPath: string;

const run = (env: Record<string, string> = {}) =>
  spawnSync('node', ['scripts/sync-db.mjs'], {
    cwd: process.cwd(),
    encoding: 'utf8',
    env: {
      ...process.env,
      VERCEL: '1',
      VERCEL_ENV: 'production',
      DATABASE_URL: 'postgres://user:secret@db.example.com:5432/va',
      PATH: `${dir}:${process.env.PATH ?? ''}`,
      NPX_LOG: logPath,
      ...env,
    },
  });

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

describe('scripts/sync-db.mjs — the payment index step', () => {
  it('names the query that finds duplicate active payments and how to recover', () => {
    const res = run({ INDEX_FILE_RC: '1' });

    expect(res.status).not.toBe(0);
    // The exact query, so the operator does not have to go looking for it.
    expect(res.stderr).toContain('FROM "Payment"');
    expect(res.stderr).toContain("status IN ('pending','created','approved','completed')");
    expect(res.stderr).toContain('HAVING count(*) > 1');
    // The recovery, per kind of duplicate, and the fact that it is not skippable.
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
    // The verification really ran, against the index by name.
    const log = readFileSync(logPath, 'utf8');
    expect(log).toContain('db execute --file prisma/manual-migrations/005_reapply_payment_index.sql');
    expect(log).toContain('db execute --stdin');
  });

  it('lets the build continue only when the index is really there', () => {
    const res = run({ INDEX_FILE_RC: '0', INDEX_VERIFY_RC: '0' });

    expect(res.status).toBe(0);
    expect(res.stdout).toContain('payment index is in place');
  });
});
