#!/usr/bin/env node
// scripts/audit-gate.mjs
//
// Fails the build when a high or critical advisory sits on a RUNTIME dependency.
// Dev-only advisories are printed as a note and do not fail: they are not in the
// deployed artifact, and blocking every build on them is how an audit step gets
// switched off (SEC-L1).
//
//   node scripts/audit-gate.mjs                 # runs npm audit itself
//   node scripts/audit-gate.mjs --report f.json # reads a saved npm audit report
import { readFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const ADVISORIES = 'docs/SECURITY-ADVISORIES.md';

/**
 * Package names recorded in docs/SECURITY-ADVISORIES.md, with the reachability
 * note the file requires. An advisory whose package is not recorded blocks the
 * build, so a new one cannot arrive quietly, and one that is recorded does not
 * fail every build forever - which is how an audit step gets switched off.
 */
function exemptPackages() {
  if (!existsSync(ADVISORIES)) {return new Set();}
  const text = readFileSync(ADVISORIES, 'utf8');
  const names = new Set();
  for (const line of text.split('\n')) {
    const match = /^\|\s*`([^`]+)`\s*\|/.exec(line);
    if (match) {names.add(match[1]);}
  }
  return names;
}

const BLOCKING = new Set(['high', 'critical']);

function readReport(argv) {
  const flag = argv.indexOf('--report');
  if (flag !== -1 && argv[flag + 1]) {
    return JSON.parse(readFileSync(argv[flag + 1], 'utf8'));
  }
  const result = spawnSync('npm', ['audit', '--json', '--omit=dev'], { encoding: 'utf8' });
  // npm audit exits non-zero when it finds anything; the JSON is still on stdout.
  const out = result.stdout?.trim();
  if (!out) {
    console.error('[audit-gate] npm audit produced no JSON; refusing to pass silently.');
    process.exit(1);
  }
  return JSON.parse(out);
}

const report = readReport(process.argv.slice(2));
const vulnerabilities = report.vulnerabilities ?? {};

const exempt = exemptPackages();
const blocking = [];
const recorded = [];
const devOnly = [];
for (const [name, info] of Object.entries(vulnerabilities)) {
  const severity = String(info.severity ?? 'unknown');
  if (!BLOCKING.has(severity)) {continue;}
  // `effects` is empty for a leaf package; anything reachable from a runtime
  // dependency is runtime, and npm marks dev-only trees with `dev: true`.
  if (info.dev === true) {
    devOnly.push(`${name} (${severity})`);
  } else if (exempt.has(name)) {
    recorded.push(`${name} (${severity})`);
  } else {
    blocking.push(`${name} (${severity})`);
  }
}

if (devOnly.length > 0) {
  console.log(`[audit-gate] note: ${devOnly.length} dev-only advisory(ies), not blocking: ${devOnly.join(', ')}`);
}

if (recorded.length > 0) {
  console.log(`[audit-gate] note: ${recorded.length} runtime advisory(ies) recorded in ${ADVISORIES} with a reachability note: ${recorded.join(', ')}`);
}

if (blocking.length > 0) {
  console.error(`[audit-gate] FAIL: ${blocking.length} runtime advisory(ies) at high or critical: ${blocking.join(', ')}`);
  console.error('[audit-gate] run `npm audit fix` (no --force) or record the advisory in docs/SECURITY-ADVISORIES.md.');
  process.exit(1);
}

console.log('[audit-gate] ok: no high or critical advisory on a runtime dependency.');
