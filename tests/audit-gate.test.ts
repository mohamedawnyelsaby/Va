// @vitest-environment node
//
// An audit step that fails on every build gets switched off, and an audit step
// that never fails protects nothing. The gate blocks a high or critical advisory
// on a runtime dependency and only notes a dev-only one (SEC-L1).
import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const run = (fixture: string) =>
  spawnSync('node', ['scripts/audit-gate.mjs', '--report', path.join('tests', 'fixtures', fixture)], {
    encoding: 'utf8',
  });

describe('the audit gate', () => {
  it('the gate fails on a runtime high and passes on a dev-only one', () => {
    const blocked = run('audit-runtime-high.json');
    expect(blocked.status).toBe(1);
    expect(blocked.stderr).toContain('some-runtime-pkg');

    const noted = run('audit-dev-only.json');
    expect(noted.status).toBe(0);
    expect(noted.stdout).toContain('dev-only');
    expect(noted.stdout).toContain('some-dev-pkg');
  });
});
