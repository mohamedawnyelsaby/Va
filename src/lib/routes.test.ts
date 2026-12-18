// @vitest-environment node
//
// Defect this guards: middleware answers 404 for a first path segment it does
// not recognise, so a page added without touching src/lib/routes.ts would be a
// live 404 in production. This test reads the app directory instead of trusting
// the list.
import { describe, it, expect } from 'vitest';
import { readdirSync } from 'fs';
import path from 'path';
import { PAGE_SEGMENTS } from '@/lib/routes';

const LOCALE_DIR = path.join(process.cwd(), 'src/app/[locale]');

describe('known page segments', () => {
  it('lists exactly the segments the app has, so no page can be 404-ed by omission', () => {
    const onDisk = readdirSync(LOCALE_DIR, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();

    expect([...PAGE_SEGMENTS].sort()).toEqual(onDisk);
  });
});
