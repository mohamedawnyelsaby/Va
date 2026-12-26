// @vitest-environment node
//
// prisma/seed.ts is a build script, not imported code, so it cannot be run
// here without a database. What it prints is still a log someone reads (it runs
// in a terminal and in CI output), and it used to print the password of the
// admin and test accounts it had just created. This is a source-level guard:
// the script must never interpolate that password into a console line again.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const source = readFileSync(path.join(process.cwd(), 'prisma', 'seed.ts'), 'utf8');

describe('prisma/seed.ts', () => {
  it('never prints the seeded account password', () => {
    expect(source).not.toContain('${seedPassword}');
    expect(source).not.toMatch(/Password:\s*\$\{/);
  });
});
