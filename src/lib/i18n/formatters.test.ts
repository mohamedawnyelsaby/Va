// @vitest-environment node
//
// Defect: dates and numbers were formatted at the call site with
// toLocaleDateString('en-US'), so Arabic pages printed "Dec 17, 2026" in the
// middle of Arabic text, and src/lib/i18n/formatters.ts — which exists for
// exactly this — was never imported by anything.
//
// These tests pin the formatters' output for both locales, and check that no
// file in the i18n / providers area reaches around them.
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'fs';
import path from 'path';
import {
  countLabel,
  formatCompactNumber,
  formatCount,
  formatCurrency,
  formatDate,
  formatDateRange,
  formatDateTime,
  formatDayMonth,
  formatDuration,
  formatList,
  formatMonthYear,
  formatNumber,
  formatPercent,
  formatRelativeTime,
  formatShortDate,
  formatTime,
  formatWeekdayDate,
  getTextDirection,
} from './formatters';

// Midday UTC so a machine west of UTC cannot roll the date backwards.
const DATE = new Date('2026-12-17T12:00:00.000Z');

describe('dates follow the locale', () => {
  it('English keeps exactly the string the old en-US call sites produced', () => {
    expect(formatShortDate(DATE, 'en')).toBe('Dec 17, 2026');
    expect(formatDate(DATE, 'en')).toBe('December 17, 2026');
    expect(formatDayMonth(DATE, 'en')).toBe('Dec 17');
    expect(formatMonthYear(DATE, 'en')).toBe('Dec 2026');
    expect(formatWeekdayDate(DATE, 'en')).toBe('Thu, Dec 17');
  });

  it('Arabic gets Arabic month names and day order, not "Dec 17, 2026"', () => {
    expect(formatShortDate(DATE, 'ar')).toBe('17 ديسمبر 2026');
    expect(formatShortDate(DATE, 'ar')).not.toMatch(/Dec/);
    expect(formatMonthYear(DATE, 'ar')).toBe('ديسمبر 2026');
    expect(formatWeekdayDate(DATE, 'ar')).toContain('ديسمبر');
  });

  it('Arabic keeps Western digits, the same as the Arabic copy already uses', () => {
    expect(formatShortDate(DATE, 'ar')).toMatch(/2026/);
    expect(formatNumber(1234.5, 'ar')).toMatch(/1[,٬]234/);
  });

  it('a range reads as one range, and collapses to a single date when an end is missing', () => {
    // Intl separates a range with thin spaces around an en dash
    expect(formatDateRange(DATE, new Date('2026-12-21T12:00:00.000Z'), 'en')).toMatch(
      /^Dec 17\s+–\s+21, 2026$/
    );
    expect(formatDateRange(DATE, '', 'en')).toBe('Dec 17, 2026');
    expect(formatDateRange('', DATE, 'en')).toBe('Dec 17, 2026');
    expect(formatDateRange('', '', 'en')).toBe('');
  });

  it('times, durations and relative times are locale aware', () => {
    expect(formatTime(DATE, 'en')).toMatch(/\d{2}:\d{2}/);
    expect(formatRelativeTime(new Date('2026-12-17T09:00:00.000Z'), 'en', DATE)).toBe('3 hours ago');
    expect(formatDuration('2026-12-17', '2026-12-18', 'en')).toBe('1 night');
    expect(formatDuration('2026-12-17', '2026-12-20', 'en')).toBe('3 nights');
    expect(formatDuration('2026-12-17', '2026-12-19', 'ar')).toBe('ليلتان');
    expect(formatDateTime(DATE, 'en')).toMatch(/December 17, 2026/);
  });
});

describe('numbers and money follow the locale', () => {
  it('formats numbers, counts, percentages and compact values', () => {
    expect(formatNumber(1234.5, 'en')).toBe('1,234.5');
    expect(formatCount(1200, 'en')).toBe('1,200');
    expect(formatPercent(25, 'en')).toBe('25%');
    expect(formatCompactNumber(12500, 'en')).toBe('13K');
    expect(formatList(['a', 'b'], 'en')).toBe('a and b');
  });

  it('formats monetary values in Pi, never in the source fiat currency', () => {
    expect(formatCurrency(420, 'USD', 'en')).toBe('π 420');
    expect(formatCurrency(420, 'USD', 'ar')).toContain('π');
    expect(formatCurrency(19.99, 'EUR', 'en')).toBe('π 19.99');
  });
});

describe('a formatter never throws on bad input', () => {
  it('an unknown or retired locale falls back instead of raising a RangeError', () => {
    expect(formatShortDate(DATE, 'fr')).toBe('Dec 17, 2026');
    expect(formatShortDate(DATE, 'not-a-locale')).toBe('Dec 17, 2026');
    expect(formatNumber(5, 'zz-ZZ')).toBe('5');
    expect(getTextDirection('ar')).toBe('rtl');
    expect(getTextDirection('fr')).toBe('ltr');
  });

  it('an invalid date returns an empty string rather than "Invalid Date"', () => {
    expect(formatDate('not a date', 'en')).toBe('');
    expect(formatShortDate(new Date('nope'), 'ar')).toBe('');
    expect(formatDateRange('nope', 'nope', 'ar')).toBe('');
    expect(formatNumber(Number.NaN, 'en')).toBe('');
  });
});

describe('nothing in this area formats dates or numbers behind the formatters', () => {
  const AREA = ['lib/i18n', 'components/providers'];

  function walk(dir: string, out: string[] = []): string[] {
    for (const name of readdirSync(dir)) {
      const full = path.join(dir, name);
      if (statSync(full).isDirectory()) {walk(full, out);}
      else {out.push(full);}
    }
    return out;
  }

  it('no direct toLocaleDateString / toLocaleString call', () => {
    const offenders: string[] = [];
    for (const area of AREA) {
      for (const file of walk(path.join(process.cwd(), 'src', area))) {
        if (!/\.(ts|tsx)$/.test(file) || /\.test\.(ts|tsx)$/.test(file)) {continue;}
        if (file.endsWith(path.join('lib', 'i18n', 'formatters.ts'))) {continue;}
        const text = readFileSync(file, 'utf8');
        for (const m of text.matchAll(/\.toLocale(?:Date|Time)?String\(/g)) {
          offenders.push(`${path.relative(process.cwd(), file)}: ${m[0]}`);
        }
      }
    }
    expect(offenders, 'call sites that bypass src/lib/i18n/formatters.ts').toEqual([]);
  });
});

describe('countLabel: a number and the noun it counts', () => {
  const forms = {
    one: 'night',
    other: 'nights',
    two: 'ليلتان',
    few: 'ليالٍ',
  };

  it('uses the English singular and plural', () => {
    expect(countLabel(1, forms, 'en')).toBe('1 night');
    expect(countLabel(2, forms, 'en')).toBe('2 nights');
    expect(countLabel(0, forms, 'en')).toBe('0 nights');
  });

  it('uses the Arabic singular, dual and plural', () => {
    expect(countLabel(1, { ...forms, one: 'ليلة' }, 'ar')).toBe('1 ليلة');
    expect(countLabel(2, forms, 'ar')).toBe('2 ليلتان');
    expect(countLabel(3, forms, 'ar')).toBe('3 ليالٍ');
    expect(countLabel(10, forms, 'ar')).toBe('10 ليالٍ');
  });

  it('goes back to the singular from 11 up, which is what Arabic does', () => {
    expect(countLabel(11, { ...forms, one: 'ليلة' }, 'ar')).toBe('11 ليلة');
    expect(countLabel(100, { ...forms, one: 'ليلة' }, 'ar')).toBe('100 ليلة');
  });

  it('takes the absolute value, so a negative count still reads sensibly', () => {
    expect(countLabel(-2, forms, 'en')).toBe('2 nights');
  });
});
