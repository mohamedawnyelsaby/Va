'use client';

// src/lib/i18n/use-formatters.ts
//
// The client-side way to format a date or a number: it reads the locale out of
// the URL the page is already on, so a component never has to thread a `locale`
// prop down (or guess one) just to print a date.
//
//   const f = useFormatters();
//   <span>{f.shortDate(booking.startDate)}</span>
//
// Server components call the functions in ./formatters directly and pass the
// locale they already receive as a param.

import { useMemo } from 'react';
import { useParams } from 'next/navigation';
import {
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
} from './formatters';
import { normalizeLocale, type SupportedLocale } from './locales';

/** The locale of the page the component is on, normalised to a supported one. */
export function useLocale(): SupportedLocale {
  const params = useParams<{ locale?: string }>();
  return normalizeLocale(params?.locale);
}

export interface Formatters {
  locale: SupportedLocale;
  date: (value: Date | string | number, options?: Intl.DateTimeFormatOptions) => string;
  shortDate: (value: Date | string | number) => string;
  dayMonth: (value: Date | string | number) => string;
  monthYear: (value: Date | string | number) => string;
  weekdayDate: (value: Date | string | number) => string;
  dateTime: (value: Date | string | number) => string;
  time: (value: Date | string | number, options?: Intl.DateTimeFormatOptions) => string;
  dateRange: (
    start: Date | string | number,
    end: Date | string | number,
    options?: Intl.DateTimeFormatOptions
  ) => string;
  relativeTime: (value: Date | string | number, now?: Date) => string;
  duration: (start: Date | string | number, end: Date | string | number) => string;
  number: (value: number, options?: Intl.NumberFormatOptions) => string;
  count: (value: number) => string;
  currency: (amount: number, currency?: string) => string;
  percent: (value: number, decimals?: number) => string;
  compact: (value: number) => string;
  list: (items: string[], type?: 'conjunction' | 'disjunction') => string;
}

/**
 * The same formatters bound to one locale. Pure, so it can be used outside React
 * (and tested without a renderer).
 */
export function buildFormatters(locale: string): Formatters {
  const active = normalizeLocale(locale);

  return {
    locale: active,
    date: (value, options) => formatDate(value, active, options),
    shortDate: (value) => formatShortDate(value, active),
    dayMonth: (value) => formatDayMonth(value, active),
    monthYear: (value) => formatMonthYear(value, active),
    weekdayDate: (value) => formatWeekdayDate(value, active),
    dateTime: (value) => formatDateTime(value, active),
    time: (value, options) => formatTime(value, active, options),
    dateRange: (start, end, options) => formatDateRange(start, end, active, options),
    relativeTime: (value, now) => formatRelativeTime(value, active, now),
    duration: (start, end) => formatDuration(start, end, active),
    number: (value, options) => formatNumber(value, active, options),
    count: (value) => formatCount(value, active),
    currency: (amount, currency) => formatCurrency(amount, currency, active),
    percent: (value, decimals) => formatPercent(value, active, decimals),
    compact: (value) => formatCompactNumber(value, active),
    list: (items, type) => formatList(items, active, type),
  };
}

export function useFormatters(): Formatters {
  const locale = useLocale();
  return useMemo<Formatters>(() => buildFormatters(locale), [locale]);
}
