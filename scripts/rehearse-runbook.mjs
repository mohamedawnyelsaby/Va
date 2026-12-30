// scripts/rehearse-runbook.mjs
//
// Run docs/DEPLOY-RUNBOOK.md against a throwaway database, exactly as written.
//
// The point of a runbook is that somebody ran it. This script reads the ```sql
// blocks out of the runbook in document order and executes them with psql, so
// the procedure that runs is the procedure in the file - editing a block edits
// the rehearsal, and a step that exists only in a script and not in the document
// cannot happen.
//
// Preconditions, both checked before anything runs:
//   1. DATABASE_URL points at localhost. Nothing here may touch a real database.
//   2. The database was built the old way: the schema is applied and there is no
//      "_prisma_migrations" table. A runbook that only works on a database with
//      migration history is not a runbook for the deploy that has none.
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const RUNBOOK = 'docs/DEPLOY-RUNBOOK.md';
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1']);

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('rehearse: DATABASE_URL is not set');
  process.exit(1);
}
const host = new URL(url).hostname;
if (!LOCAL_HOSTS.has(host)) {
  console.error(`rehearse: refusing to run against "${host}": this is a throwaway-database procedure`);
  process.exit(1);
}

const psql = (sql, args = ['-f', '-']) => {
  const result = spawnSync('psql', [url, '-X', '-q', '-v', 'ON_ERROR_STOP=1', ...args], {
    input: sql,
    encoding: 'utf8',
  });
  if (result.error) {
    console.error('rehearse: could not run psql:', result.error.message);
    process.exit(1);
  }
  return result;
};

// The old way: schema applied, no migration history.
const history = psql("SELECT to_regclass('public._prisma_migrations') IS NOT NULL;", ['-t', '-A']);
if (history.status !== 0) {
  console.error(history.stderr);
  process.exit(1);
}
if (history.stdout.trim() === 't') {
  console.error('rehearse: this database has a _prisma_migrations table; build it the old way (schema applied, no history)');
  process.exit(1);
}
console.log('rehearse: the database was built the old way (no _prisma_migrations)');

const document = readFileSync(RUNBOOK, 'utf8');
const steps = [...document.matchAll(/```sql\n([\s\S]*?)```/g)].map((match) => match[1].trim());
if (steps.length === 0) {
  console.error(`rehearse: ${RUNBOOK} has no \`\`\`sql blocks`);
  process.exit(1);
}

let failed = false;
steps.forEach((sql, index) => {
  const step = index + 1;
  console.log(`\n=== step ${step} of ${steps.length} ===`);
  console.log(sql);
  console.log('--- output ---');
  const result = psql(sql);
  if (result.stdout.trim()) {console.log(result.stdout.trim());}
  if (result.stderr.trim()) {console.log(result.stderr.trim());}
  if (result.status !== 0) {
    console.error(`\nstep ${step} FAILED with exit ${result.status}`);
    failed = true;
  }
});

if (failed) {
  console.error('\nrehearse: the runbook did not complete');
  process.exit(1);
}
console.log(`\nrehearse: ${steps.length} steps ran, including the verification queries and the rollback`);
