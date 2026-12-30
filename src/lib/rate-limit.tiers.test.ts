// @vitest-environment node
//
// A tier with no call site is a limit nobody is subject to. `login` and
// `loginEmail` were left behind when sign-in moved to the Pi flow, so they read
// as protection in the config while limiting nothing (SEC-M1). This test walks
// the source and requires every tier to be used somewhere, so the next dead tier
// cannot hide.
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { TIER_CONFIG } from '@/lib/rate-limit';

const SRC = path.join(process.cwd(), 'src');

const sourceFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((entry) => {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {return sourceFiles(full);}
    if (!/\.(ts|tsx)$/.test(entry) || /\.test\.(ts|tsx)$/.test(entry)) {return [];}
    return [full];
  });

const allSource = sourceFiles(SRC).map((file) => readFileSync(file, 'utf8')).join('\n');

describe('every tier has a call site', () => {
  it('every tier has a call site', () => {
    const unused = Object.keys(TIER_CONFIG).filter(
      (tier) => !new RegExp(`checkRateLimit\\([^)]*'${tier}'`).test(allSource)
    );

    expect(unused).toEqual([]);
  });
});
