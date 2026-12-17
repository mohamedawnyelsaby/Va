// @vitest-environment node
//
// Defect this guards: no route had a loading.tsx, so a navigation kept the old
// page on screen until the new one arrived and the app looked broken. Each
// data route now declares one, and each declaration must use the single
// shared component rather than growing a fourth loading style of its own.
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'fs';
import path from 'path';

const LOCALE_DIR = path.join(process.cwd(), 'src/app/[locale]');
const SHARED = '@/components/ui/route-loading';

const VARIANTS = ['spinner', 'cards', 'list', 'detail', 'stats', 'chat'] as const;

const ROUTES: Array<{ dir: string; variant: (typeof VARIANTS)[number] }> = [
  { dir: '.', variant: 'spinner' },
  { dir: 'hotels', variant: 'cards' },
  { dir: 'hotels/[id]', variant: 'detail' },
  { dir: 'attractions', variant: 'cards' },
  { dir: 'attractions/[id]', variant: 'detail' },
  { dir: 'restaurants', variant: 'cards' },
  { dir: 'restaurants/[id]', variant: 'detail' },
  { dir: 'cities', variant: 'cards' },
  { dir: 'bookings', variant: 'list' },
  { dir: 'booking', variant: 'detail' },
  { dir: 'dashboard', variant: 'stats' },
  { dir: 'favorites', variant: 'cards' },
  { dir: 'wallet', variant: 'list' },
  { dir: 'search', variant: 'list' },
  { dir: 'ai', variant: 'chat' },
];

const read = (dir: string) => readFileSync(path.join(LOCALE_DIR, dir, 'loading.tsx'), 'utf8');

describe('route loading states', () => {
  it('every data route has one', () => {
    const missing = ROUTES.filter(({ dir }) => !existsSync(path.join(LOCALE_DIR, dir, 'loading.tsx')));
    expect(missing.map((m) => m.dir)).toEqual([]);
  });

  it('each one renders the shared component with its variant', () => {
    for (const { dir, variant } of ROUTES) {
      const src = read(dir);
      expect(src, dir).toContain(`from '${SHARED}'`);
      expect(src, dir).toContain(`variant="${variant}"`);
      expect(src, dir).toContain('<RouteLoading');
    }
  });

  it('none of them re-implements a loading screen of its own', () => {
    for (const { dir } of ROUTES) {
      const src = read(dir);
      expect(src, dir).not.toContain('<div');
      expect(src, dir).not.toContain('<span');
      expect(src, dir).not.toContain('animate-spin');
      expect(src, dir).not.toContain('className');
    }
  });

  it('uses only variants the component defines', () => {
    for (const { dir } of ROUTES) {
      const used = [...read(dir).matchAll(/variant="([a-z]+)"/g)].map((m) => m[1]);
      expect(used.length, dir).toBe(1);
      expect(VARIANTS, dir).toContain(used[0]);
    }
  });
});

describe('locale error boundary', () => {
  const file = path.join(LOCALE_DIR, 'error.tsx');

  it('exists inside the locale segment, so the page keeps its chrome', () => {
    expect(existsSync(file)).toBe(true);
  });

  it('is a client component, as Next requires of an error boundary', () => {
    expect(readFileSync(file, 'utf8').startsWith("'use client';")).toBe(true);
  });

  it('never renders the raw error message', () => {
    // Comments are stripped first: the file explains in prose why it does not
    // print error.message, and that sentence must not trip the check.
    const code = readFileSync(file, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '');
    expect(code).not.toMatch(/error\.message/);
    expect(code).not.toMatch(/\{error\}/);
  });

  it('is written in the product, not in Tailwind grey', () => {
    const src = readFileSync(file, 'utf8');
    expect(src).toContain('EmptyState');
    expect(src).not.toMatch(/bg-gray|text-destructive|from-gray/);
  });
});
