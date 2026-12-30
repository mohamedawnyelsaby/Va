// @vitest-environment node
//
// PI-8: the Docker/Railway path could not be configured for Pi.
//
// `next build` inlines every NEXT_PUBLIC_* value it finds, and the builder stage
// had none of them as build args, so a `docker build` baked `undefined` into the
// client bundle - the app id, the network, the display rates and the feature
// flags all arrived empty, and the image looked fine until a visitor opened it.
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {sourceFiles(path, out);}
    else if (/\.(ts|tsx)$/.test(entry) && !/\.test\.(ts|tsx)$/.test(entry)) {out.push(path);}
  }
  return out;
}

/** Every NEXT_PUBLIC_* name the build can inline. */
function inlinedNames(): string[] {
  const texts = [
    readFileSync(join(ROOT, 'next.config.mjs'), 'utf8'),
    ...sourceFiles(join(ROOT, 'src')).map((f) => readFileSync(f, 'utf8')),
  ];
  const names = new Set<string>();
  for (const text of texts) {
    for (const match of text.matchAll(/NEXT_PUBLIC_[A-Z0-9_]+/g)) {names.add(match[0]);}
  }
  return [...names].sort();
}

const dockerfile = readFileSync(join(ROOT, 'Dockerfile'), 'utf8');
const builderStage = dockerfile.split('AS builder')[1]?.split('FROM ')[0] ?? '';
const compose = readFileSync(join(ROOT, 'docker-compose.yml'), 'utf8');

describe('the Docker build', () => {
  it('declares a build arg for every NEXT_PUBLIC value the build inlines', () => {
    const missing = inlinedNames().filter((name) => !new RegExp(`^ARG ${name}$`, 'm').test(builderStage));
    expect(missing).toEqual([]);
  });

  it('turns every build arg into an env var before the build runs', () => {
    const names = inlinedNames();
    const buildIndex = builderStage.indexOf('RUN npm run build');
    expect(buildIndex).toBeGreaterThan(-1);
    const beforeBuild = builderStage.slice(0, buildIndex);
    const missing = names.filter((name) => !new RegExp(`^ENV ${name}=`, 'm').test(beforeBuild));
    expect(missing).toEqual([]);
  });

  it('passes every arg through docker-compose', () => {
    const argsBlock = compose.split('args:')[1] ?? '';
    const missing = inlinedNames().filter((name) => !new RegExp(`^\\s+${name}:`, 'm').test(argsBlock));
    expect(missing).toEqual([]);
  });

  it('keeps the display rates working when they arrive as an arg', () => {
    const config = readFileSync(join(ROOT, 'next.config.mjs'), 'utf8');
    expect(config).toContain('process.env.NEXT_PUBLIC_PI_RATES || JSON.stringify(piRates)');
  });
});
