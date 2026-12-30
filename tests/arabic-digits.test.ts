// @vitest-environment node
//
// FE-28: mixed numeral systems in the Arabic plan copy.
//
// Every number the app formats at runtime uses Latin digits - intlLocale() pins
// `-u-nu-latn` - so a hand-written Arabic-Indic numeral sat beside a formatted
// one in the same sentence: "٩٠٠" next to a rate the formatter rendered as 900.
// One copy, one numeral system.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const words = readFileSync(join(process.cwd(), 'src/components/plan/words.ts'), 'utf8');

describe('the Arabic plan copy', () => {
  it('uses the same digits as the formatter', () => {
    const arabicIndic = words.match(/[\u0660-\u0669\u06F0-\u06F9]/g) ?? [];
    expect(arabicIndic).toEqual([]);
  });

  it('keeps the prose around them', () => {
    // The numbers changed, not the sentences.
    expect(words).toContain('budgetPlaceholder: \'900\'');
    expect(words).toContain('بنيت 5 خطط');
  });
});
