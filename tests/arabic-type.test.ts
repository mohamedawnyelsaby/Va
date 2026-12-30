// @vitest-environment node
//
// FE-27: `font-weight: 900` on Arabic headings.
//
// Cairo ships 300 to 600 only (globals.css says so in the rule that forbids 700
// and above for Arabic), so a 900 makes the browser synthesise a bold: the joins
// thicken unevenly and the script looks damaged. Both rules that carried it now
// ask for 600.
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();

function cssFiles(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {cssFiles(path, out);}
    else if (entry.endsWith('.css')) {out.push(path);}
  }
  return out;
}

/** Rules whose selector targets Arabic, with the declarations that follow. */
function arabicRules(css: string): { selector: string; body: string }[] {
  const rules: { selector: string; body: string }[] = [];
  for (const match of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selector = match[1].trim();
    if (!/:lang\(ar\)|\[dir=["']?rtl/.test(selector)) {continue;}
    rules.push({ selector, body: match[2] });
  }
  return rules;
}

describe('Arabic type', () => {
  it('no Arabic rule asks for a weight Cairo does not ship', () => {
    const offenders: string[] = [];
    for (const file of cssFiles(join(ROOT, 'src'))) {
      for (const rule of arabicRules(readFileSync(file, 'utf8'))) {
        for (const weight of rule.body.matchAll(/font-weight:\s*(\d+)/g)) {
          if (Number(weight[1]) > 600) {
            offenders.push(`${file.replace(ROOT + '/', '')} ${rule.selector} -> ${weight[1]}`);
          }
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it('the two headings that carried 900 ask for 600', () => {
    for (const path of [
      'src/app/[locale]/profile/page.module.css',
      'src/app/[locale]/favorites/page.module.css',
    ]) {
      const css = readFileSync(join(ROOT, path), 'utf8');
      expect(css).toContain(':lang(ar)');
      expect(css).toContain('font-weight: 600');
      expect(css).not.toContain('font-weight: 900');
    }
  });
});
