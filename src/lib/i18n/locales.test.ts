// @vitest-environment node
//
// FE-24: an empty translation key.
//
// `ar.hero.heading3` was the empty string where `en.hero.heading3` is "You", so
// an Arabic page rendered a heading with nothing in it. This walks both locale
// objects and fails on any key that has text in one language and nothing in the
// other, so the next empty pair is caught where it is written.
import { describe, it, expect } from 'vitest';
import { en } from './locales/en';
import { ar } from './locales/ar';

type AnyRecord = Record<string, unknown>;

/** Every leaf path whose value is a string, with that string. */
function strings(value: unknown, path: string[] = [], out: [string, string][] = []): [string, string][] {
  if (typeof value === 'string') {
    out.push([path.join('.'), value]);
    return out;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => strings(item, [...path, String(index)], out));
    return out;
  }
  if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value as AnyRecord)) {
      strings(child, [...path, key], out);
    }
  }
  return out;
}

const enStrings = new Map(strings(en));
const arStrings = new Map(strings(ar));

describe('the two locales', () => {
  it('no locale has an empty string where another has text', () => {
    const gaps: string[] = [];
    for (const [path, value] of enStrings) {
      if (!value.trim()) {continue;}
      const arabic = arStrings.get(path);
      if (arabic !== undefined && !arabic.trim()) {gaps.push(path);}
    }
    for (const [path, value] of arStrings) {
      if (!value.trim()) {continue;}
      const english = enStrings.get(path);
      if (english !== undefined && !english.trim()) {gaps.push(path);}
    }
    expect(gaps).toEqual([]);
  });

  it('the group that held the empty heading is gone', () => {
    // FE-25's sweep found `hero` had no reader anywhere, so the group was
    // deleted rather than filled: FE-24's row allows either, and a key nothing
    // reads is dead weight whichever language it is written in.
    expect(arStrings.has('hero.heading3')).toBe(false);
    expect(enStrings.has('hero.heading3')).toBe(false);
  });
});
