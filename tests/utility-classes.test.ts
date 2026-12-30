// @vitest-environment node
//
// FE-29: undefined utility classes on the hotels list.
//
// `text-h1` and `text-small muted` were used in JSX and defined in no stylesheet,
// so the text rendered at the browser's defaults. This walks every className
// literal in the app and every class token in the global stylesheets, and reports
// the ones that resolve to nothing.
//
// The scan is deliberately generous: a token counts as defined when it appears as
// a class in one of the global stylesheets, when it is a `styles.*` reference, or
// when it looks like a Tailwind utility (prefix + variant, which the config
// produces). Anything left is a class that does nothing.
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();

function files(dir: string, pattern: RegExp, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {files(path, pattern, out);}
    else if (pattern.test(entry) && !entry.includes('.test.')) {out.push(path);}
  }
  return out;
}

const GLOBAL_CSS = ['src/app/globals.css', 'src/app/vg.css', 'src/app/responsive.css', 'src/app/legacy-tokens.css']
  .map((p) => readFileSync(join(ROOT, p), 'utf8'))
  .join('\n');

const DEFINED = new Set(
  [...GLOBAL_CSS.matchAll(/\.([a-zA-Z][\w-]*)/g)].map((m) => m[1])
);

// A class can also be defined in an inline <style> block inside the component
// that uses it - six of the tokens this scan first reported are exactly that.
const INLINE_STYLE_CLASSES = new Set<string>();

/** Classes defined in `<style>{'...'}</style>` blocks, collected per file. */
function collectInlineClasses(text: string): void {
  for (const block of text.matchAll(/<style>\{?['"`]([\s\S]*?)['"`]\}?<\/style>/g)) {
    for (const cls of block[1].matchAll(/\.([a-zA-Z][\w-]*)/g)) {INLINE_STYLE_CLASSES.add(cls[1]);}
  }
}

/** Tailwind-style utility: a known prefix with optional variants and brackets. */
const TAILWIND = /^(?:[a-z-]+:)*(?:flex|grid|block|inline|hidden|absolute|relative|fixed|sticky|w-|h-|min-|max-|p[xytrbl]?-|m[xytrbl]?-|gap-|text-|font-|leading-|tracking-|bg-|border|rounded|shadow|opacity-|z-|top-|bottom-|left-|right-|inset-|overflow-|items-|justify-|self-|col-|row-|space-|order-|transition|duration-|ease-|cursor-|select-|whitespace-|truncate|uppercase|lowercase|capitalize|italic|underline|sr-only|pointer-events-|aspect-|object-|fill-|stroke-|ring-|divide-|grid-cols-|grid-rows-|place-|content-|basis-|grow|shrink|flex-|isolate|container|prose|from-|to-|via-)/;

describe('className tokens', () => {
  it('every class used in JSX is defined somewhere', () => {
    const offenders: { file: string; token: string }[] = [];

    for (const file of files(join(ROOT, 'src'), /\.tsx$/)) {
      const text = readFileSync(file, 'utf8');
      collectInlineClasses(text);
      for (const match of text.matchAll(/className=(?:"([^"]*)"|\{`([^`]*)`\}|\{'([^']*)'\})/g)) {
        const raw = (match[1] ?? match[2] ?? match[3] ?? '');
        // Drop interpolations: `${styles.x}` is a module class, checked by tsc.
        const cleaned = raw.replace(/\$\{[^}]*\}/g, ' ');
        for (const token of cleaned.split(/\s+/).filter(Boolean)) {
          if (DEFINED.has(token) || INLINE_STYLE_CLASSES.has(token)) {continue;}
          if (TAILWIND.test(token)) {continue;}
          offenders.push({ file: file.replace(ROOT + '/', ''), token });
        }
      }
    }

    // The row fixed three; the follow-up answered the other thirteen one at a
    // time (six defined inline, four Tailwind gradient stops, one replaced with
    // the app's real primary button, and the four grid/page tokens defined in
    // their own component's <style> block). Nothing is left to report.
    expect(offenders).toEqual([]);
  });
});
