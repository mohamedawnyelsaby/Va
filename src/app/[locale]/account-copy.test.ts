// @vitest-environment node
//
// The four account pages were hardcoded English with
// toLocaleDateString('en-US'). Two things keep that from creeping back:
// every locale carries the account copy, and the page sources contain no
// English literals or 'en-US' dates at all.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';
import { translations, type Locale } from '@/lib/i18n/translations';

// FE-25: only en and ar are routed and bundled now.
const LOCALES: Locale[] = ['en', 'ar'];

const ACCOUNT_KEYS = [
  'signInTitle', 'signInDesc', 'signInCta',
  'loadErrorTitle', 'loadErrorDesc', 'retry',
  'exploreHotels',
  'statusConfirmed', 'statusPending', 'statusApproved', 'statusCompleted',
  'statusCancelled', 'statusFailed', 'statusRefundRequested',
  'typeHotel', 'typeAttraction', 'typeRestaurant',
] as const;

const DASHBOARD_KEYS = [
  'overline', 'welcomeTemplate', 'loading', 'statBookings', 'statReviews',
  'statFavorites', 'recentBookings', 'quickActions', 'findHotels',
  'myBookings', 'emptyTitle', 'emptyDesc', 'testnetLink',
] as const;

const BOOKINGS_KEYS = [
  'overline', 'titleEm', 'emptyHint', 'exploreAttractions', 'cancel',
  'cancelling', 'requestRefund', 'requesting', 'refundConfirm',
  'cancelError', 'cancelFailed',
] as const;

const WALLET_KEYS = [
  'overline', 'titleEm', 'piBrowserDesc', 'connecting', 'piUserLabel',
  'piAccount', 'activePayment', 'paymentHistory', 'noTransactions',
  'noTransactionsDesc',
] as const;

const PAGES: Record<string, readonly string[]> = {
  'dashboard': DASHBOARD_KEYS,
  'bookings': BOOKINGS_KEYS,
  'wallet': WALLET_KEYS,
};

const pageSource = (name: string) =>
  readFileSync(path.join(process.cwd(), 'src/app/[locale]', name, 'page.tsx'), 'utf8');

describe('account copy lives in translations.ts', () => {
  it('every locale fills in every account key', () => {
    const missing: string[] = [];
    for (const locale of LOCALES) {
      const tr = translations[locale];
      for (const key of ACCOUNT_KEYS) {
        if (!tr.account[key]) {missing.push(`${locale}.account.${key}`);}
      }
      for (const [page, keys] of Object.entries(PAGES)) {
        const copy = tr.pages[page as 'dashboard' | 'bookings' | 'wallet'] as unknown as Record<string, string>;
        for (const key of keys) {
          if (!copy[key]) {missing.push(`${locale}.pages.${page}.${key}`);}
        }
      }
    }
    expect(missing, 'empty or missing copy').toEqual([]);
  });

  it('is actually translated: Arabic differs from English', () => {
    const same: string[] = [];
    for (const key of ACCOUNT_KEYS) {
      if (translations.ar.account[key] === translations.en.account[key]) {same.push(`account.${key}`);}
    }
    for (const [page, keys] of Object.entries(PAGES)) {
      for (const key of keys) {
        const ar = (translations.ar.pages[page as 'dashboard' | 'bookings' | 'wallet'] as unknown as Record<string, string>)[key];
        const en = (translations.en.pages[page as 'dashboard' | 'bookings' | 'wallet'] as unknown as Record<string, string>)[key];
        if (ar === en) {same.push(`pages.${page}.${key}`);}
      }
    }
    expect(same, 'keys still carrying the English string').toEqual([]);
  });

  it('keeps the accent word inside the heading it decorates', () => {
    for (const locale of LOCALES) {
      expect(translations[locale].pages.bookings.title).toContain(translations[locale].pages.bookings.titleEm);
      expect(translations[locale].pages.wallet.title).toContain(translations[locale].pages.wallet.titleEm);
      expect(translations[locale].pages.dashboard.welcomeTemplate).toContain('{name}');
    }
  });
});

describe('account pages carry no hardcoded copy or dates', () => {
  const cases: Array<[string, string[]]> = [
    ['dashboard', ['Total Bookings', 'Reviews Written', 'Saved Places', 'Recent Bookings', 'Quick Actions', 'Loading Dashboard', 'Explore Hotels']],
    ['bookings', ['No Bookings Yet', 'Confirmed', 'Refund Requested', 'Request Refund', 'Cancelling', 'Explore Hotels', 'Attractions']],
    ['wallet', ['Payment History', 'No Transactions', 'Pi Browser Required', 'Connect Pi Wallet', 'Pi Network User']],
    ['profile', ['Gold Member', 'points', 'earnPoints']],
  ];

  it('none of them formats dates with a hardcoded en-US locale', () => {
    for (const name of ['dashboard', 'bookings', 'wallet', 'profile']) {
      const src = pageSource(name);
      expect(src, `${name} still uses toLocaleDateString`).not.toContain('toLocaleDateString');
      expect(src, `${name} still hardcodes en-US`).not.toContain('en-US');
    }
  });

  it('none of them hardcodes the English copy that moved into translations.ts', () => {
    const offenders: string[] = [];
    for (const [name, strings] of cases) {
      const src = pageSource(name);
      for (const s of strings) {
        if (src.includes(`'${s}'`) || src.includes(`>${s}<`)) {offenders.push(`${name}: ${s}`);}
      }
    }
    expect(offenders).toEqual([]);
  });

  it('all four read their copy from translations.ts', () => {
    for (const name of ['dashboard', 'bookings', 'wallet', 'profile']) {
      expect(pageSource(name), name).toContain('@/lib/i18n/translations');
    }
  });
});
