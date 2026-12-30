// @vitest-environment node
//
// FE-25: a group with no reader is dead weight in the bundle.
//
// The sweep that decides this is a walk over the source, not a grep of the
// commit message: every top-level group in the English object must be read
// somewhere outside the locale files, by `t(...).<group>` or by the group name
// as a string (a computed access counts).
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { translations } from '@/lib/i18n/translations';

const ROOT = process.cwd();

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {sourceFiles(path, out);}
    else if (/\.(ts|tsx)$/.test(entry) && !/\.test\.(ts|tsx)$/.test(entry)) {out.push(path);}
  }
  return out;
}

// Everything that reads copy, minus the locale files themselves.
const readers = sourceFiles(join(ROOT, 'src'))
  .filter((f) => !f.includes('/i18n/locales/') && !f.endsWith('/i18n/translations.ts'))
  .map((f) => readFileSync(f, 'utf8'))
  .join('\n');

describe('the translation groups', () => {
  it('every group is read somewhere', () => {
    const unread = Object.keys(translations.en).filter(
      (group) => !new RegExp(`\\.${group}\\b|['"]${group}['"]`).test(readers)
    );
    expect(unread).toEqual([]);
  });
});
