// src/lib/i18n/formatters.ts
//
// The one place that turns a Date or a number into the string a visitor reads.
//
// Nothing in the app should call `toLocaleDateString` / `toLocaleString`
// directly. Two things went wrong when it did: the call sites hard-coded
// 'en-US', so Arabic pages printed "Dec 17, 2026" in the middle of Arabic text,
// and the ones that passed no locale at all took the *runtime's* locale, which
// is the server's during SSR and the visitor's in the browser — the two
// disagree and React reports a hydration mismatch.
//
// Every function takes the locale as its last-but-options argument, defaults to
// English, normalises anything unknown to a supported locale, and returns an
// empty string rather than throwing when the input is not a real date.

import { intlLocale, normalizeLocale, localeDirection } from './locales';
import { toPiDisplay } from '@/lib/utils';

function toDate(value: Date | string | number): Date | null {
  if (value instanceof Date) {
    return Number.isFinite(value.getTime()) ? value : null;
  }
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date : null;
}

/** Intl throws on a malformed tag or an out-of-range date; a formatter never should. */
function safe(run: () => string, fallback: string): string {
  try {
    return run();
  } catch {
    return fallback;
  }
}

// ── Dates ───────────────────────────────────────────────────────────────────

/** "December 17, 2026" / "١٧ ديسمبر ٢٠٢٦" (Western digits: "17 ديسمبر 2026"). */
export function formatDate(
  date: Date | string | number,
  locale: string = 'en',
  options?: Intl.DateTimeFormatOptions
): string {
  const dateObj = toDate(date);
  if (!dateObj) {return '';}

  // Caller options replace the default shape rather than being merged into it:
  // asking for { month: 'short' } must not drag the default `year` back in.
  const formatOptions: Intl.DateTimeFormatOptions = options ?? {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  };

  return safe(
    () => new Intl.DateTimeFormat(intlLocale(locale), formatOptions).format(dateObj),
    ''
  );
}

/** "Dec 17, 2026" / "17 ديسمبر 2026" — the compact form used in lists and tables. */
export function formatShortDate(date: Date | string | number, locale: string = 'en'): string {
  return formatDate(date, locale, { year: 'numeric', month: 'short', day: 'numeric' });
}

/** "Dec 17" / "17 ديسمبر" — day and month only, for dense rows. */
export function formatDayMonth(date: Date | string | number, locale: string = 'en'): string {
  return formatDate(date, locale, { month: 'short', day: 'numeric' });
}

/** "Dec 2026" / "ديسمبر ٢٠٢٦" — the form used for "member since" style labels. */
export function formatMonthYear(date: Date | string | number, locale: string = 'en'): string {
  return formatDate(date, locale, { month: 'short', year: 'numeric' });
}

/** "Thu, 17 Dec" / "الخميس، ١٧ ديسمبر" — the form used by the booking calendar. */
export function formatWeekdayDate(date: Date | string | number, locale: string = 'en'): string {
  return formatDate(date, locale, { weekday: 'short', day: 'numeric', month: 'short' });
}

/** "December 17, 2026 at 14:05" in the visitor's locale. */
export function formatDateTime(date: Date | string | number, locale: string = 'en'): string {
  return formatDate(date, locale, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** "02:05 PM" / "٠٢:٠٥ م" (Western digits: "02:05 م"). */
export function formatTime(
  date: Date | string | number,
  locale: string = 'en',
  options?: Intl.DateTimeFormatOptions
): string {
  const dateObj = toDate(date);
  if (!dateObj) {return '';}
  return safe(
    () =>
      new Intl.DateTimeFormat(intlLocale(locale), {
        hour: '2-digit',
        minute: '2-digit',
        ...options,
      }).format(dateObj),
    ''
  );
}

/**
 * "Dec 17 – Dec 21, 2026" / "١٧ ديسمبر – ٢١ ديسمبر ٢٠٢٦".
 * Falls back to a single date when either end is missing or invalid.
 */
export function formatDateRange(
  start: Date | string | number,
  end: Date | string | number,
  locale: string = 'en',
  options?: Intl.DateTimeFormatOptions
): string {
  const formatOptions: Intl.DateTimeFormatOptions = options ?? {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  };

  const startObj = toDate(start);
  const endObj = toDate(end);
  // a missing end reads as a single date, in the same shape as the range
  if (!startObj) {return endObj ? formatDate(endObj, locale, formatOptions) : '';}
  if (!endObj) {return formatDate(startObj, locale, formatOptions);}

  return safe(
    () =>
      new Intl.DateTimeFormat(intlLocale(locale), formatOptions).formatRange(startObj, endObj),
    `${formatDate(startObj, locale, formatOptions)} – ${formatDate(endObj, locale, formatOptions)}`
  );
}

/** "3 hours ago" / "قبل ٣ ساعات". Pass `now` in tests to keep the output fixed. */
export function formatRelativeTime(
  date: Date | string | number,
  locale: string = 'en',
  now: Date = new Date()
): string {
  const dateObj = toDate(date);
  if (!dateObj) {return '';}

  const diffInSeconds = Math.floor((now.getTime() - dateObj.getTime()) / 1000);
  let rtf: Intl.RelativeTimeFormat;
  try {
    rtf = new Intl.RelativeTimeFormat(intlLocale(locale), { numeric: 'auto' });
  } catch {
    return '';
  }

  const steps: [number, Intl.RelativeTimeFormatUnit][] = [
    [60, 'second'],
    [60, 'minute'],
    [24, 'hour'],
    [30, 'day'],
    [12, 'month'],
  ];

  let value = diffInSeconds;
  for (const [size, unit] of steps) {
    if (Math.abs(value) < size) {
      return safe(() => rtf.format(-value, unit), '');
    }
    value = Math.floor(value / size);
  }
  return safe(() => rtf.format(-value, 'year'), '');
}

/**
 * "3 nights" / "٣ ليالٍ" — the length of a stay.
 *
 * "night" is not one of the units Intl sanctions, so the plural is picked here:
 * Arabic has a dual form English does not, and the English wording stays exactly
 * as it was.
 */
export function formatDuration(
  startDate: Date | string | number,
  endDate: Date | string | number,
  locale: string = 'en'
): string {
  const start = toDate(startDate);
  const end = toDate(endDate);
  if (!start || !end) {return '';}

  const diffInDays = Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
  const nights = Math.abs(diffInDays);

  if (normalizeLocale(locale) === 'ar') {
    if (nights === 1) {return 'ليلة واحدة';}
    if (nights === 2) {return 'ليلتان';}
    if (nights <= 10) {return `${formatNumber(nights, locale)} ليالٍ`;}
    return `${formatNumber(nights, locale)} ليلة`;
  }

  return nights === 1 ? '1 night' : `${formatNumber(nights, locale)} nights`;
}

// ── Numbers and money ───────────────────────────────────────────────────────

/** Formats prices in Pi only, matching the displayed and charged transaction currency. */
export function formatCurrency(
  amount: number,
  currency: string = 'USD',
  locale: string = 'en'
): string {
  if (!Number.isFinite(amount)) {return 'π —';}
  const pi = toPiDisplay(amount, currency);
  return pi === null ? 'π —' : `π ${formatNumber(pi, locale, { maximumFractionDigits: 2 })}`;
}

/**
 * The exact Pi amount, to the Pi the server charges: `π 1382.30`.
 *
 * FE-17: the payment screen printed the raw number, so a charge of
 * 1382.3040000000001 appeared with every digit of its floating-point tail.
 * Two decimals and a thousands separator, in Latin digits - the amount is a
 * number the person is about to approve, not prose, so it does not follow the
 * page's numeral system.
 */
export function formatPiExact(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {return 'π —';}
  return `π ${new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value)}`;
}

/** 1234.5 → "1,234.5" / "١٬٢٣٤٫٥" (Western digits: "1,234.5"). */
export function formatNumber(
  number: number,
  locale: string = 'en',
  options?: Intl.NumberFormatOptions
): string {
  if (!Number.isFinite(number)) {return '';}
  return safe(() => new Intl.NumberFormat(intlLocale(locale), options).format(number), String(number));
}

/** A plain count: review totals, result totals, member totals. */
export function formatCount(count: number, locale: string = 'en'): string {
  return formatNumber(count, locale);
}

/**
 * The Arabic noun that goes with a count of results. Arabic agrees the noun with
 * the number: 2 takes نتيجتان, 3-10 take the plural نتائج, 11 and above take the
 * singular نتيجة again. The search and hotel pages printed the singular for every
 * count, so "3 نتيجة" and "2 نتيجة" were both wrong.
 *
 * The digit stays in the page (it is styled separately); this returns the word only.
 * Same shape as the night count in formatDuration above.
 */
export function arabicResultUnit(count: number): string {
  switch (new Intl.PluralRules('ar').select(count)) {
    case 'two': return 'نتيجتان';
    case 'few': return 'نتائج';
    default: return 'نتيجة';
  }
}

/**
 * A count and the noun it counts: "1 night", "3 nights", and the Arabic forms
 * the noun actually takes — singular (1), dual (2), plural (3-10) and the
 * singular again from 11 up, which is what Arabic uses there.
 *
 * Pass `two` and `few` for Arabic; they fall back to `other` when a caller does
 * not need them.
 */
export function countLabel(
  count: number,
  forms: { one: string; other: string; two?: string; few?: string },
  locale: string = 'en'
): string {
  const n = Math.abs(Math.trunc(count));
  if (locale === 'ar') {
    const rule = new Intl.PluralRules('ar').select(n);
    const word =
      rule === 'two' ? (forms.two ?? forms.other)
      : rule === 'few' ? (forms.few ?? forms.other)
      : forms.one;
    return `${n} ${word}`;
  }
  return `${n} ${n === 1 ? forms.one : forms.other}`;
}

/** 0.25 → "25%". `value` is a percentage (25), not a fraction (0.25). */
export function formatPercent(
  value: number,
  locale: string = 'en',
  decimals: number = 0
): string {
  if (!Number.isFinite(value)) {return '';}
  return safe(
    () =>
      new Intl.NumberFormat(intlLocale(locale), {
        style: 'percent',
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      }).format(value / 100),
    `${value}%`
  );
}

/** 12500 → "12.5K" / "١٢٫٥ ألف" (Western digits: "12.5 ألف"). */
export function formatCompactNumber(number: number, locale: string = 'en'): string {
  if (!Number.isFinite(number)) {return '';}
  return safe(
    () =>
      new Intl.NumberFormat(intlLocale(locale), {
        notation: 'compact',
        compactDisplay: 'short',
      }).format(number),
    String(number)
  );
}

/** ["a", "b", "c"] → "a, b and c" / "أ و ب و ج". */
export function formatList(
  items: string[],
  locale: string = 'en',
  type: 'conjunction' | 'disjunction' = 'conjunction'
): string {
  if (items.length === 0) {return '';}
  return safe(
    () => new Intl.ListFormat(intlLocale(locale), { style: 'long', type }).format(items),
    items.join(', ')
  );
}

/** 'rtl' for Arabic, 'ltr' otherwise. Re-exported so callers need one import. */
export function getTextDirection(locale: string): 'ltr' | 'rtl' {
  return localeDirection(locale);
}
