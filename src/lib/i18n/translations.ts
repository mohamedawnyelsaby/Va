import type { PiSignInFailure } from '@/lib/pi-network/sign-in-failure';
// PATH: src/lib/i18n/translations.ts
// Complete translations for all supported locales

import { en } from './locales/en';
import { ar } from './locales/ar';

// FE-25: only the routed locales are bundled. fr/es/de/zh/ja/ru had entries in
// this map and no route: middleware.ts retires them to /en, and every one of
// their strings was the English block. Their files stay for now (FE-25's group
// deletions touch them); nothing imports them.
export type Locale = 'en' | 'ar';

/**
 * One titled block on a legal page. `body` may carry the token `{email}`,
 * which the page replaces with the address it publishes (LegalText in
 * src/components/legal/LegalDocument.tsx). The address therefore stays in one
 * place — src/lib/contact.ts — and can never drift between the two languages.
 */
export interface LegalSection {
  title: string;
  body: string;
}

/** A card on the trust and safety pages. The icon is a glyph, not text. */
export interface LegalPillar {
  icon?: string;
  title: string;
  desc: string;
}

export interface LegalFaq {
  q: string;
  a: string;
}

/** A figure on the about page. `num` is a number or a short Latin mark. */
export interface LegalStat {
  num: string;
  label: string;
  desc: string;
}

export interface LegalValue {
  title: string;
  desc: string;
}

/** A page made of a heading and a list of titled blocks (privacy, terms). */
export interface LegalDocumentCopy {
  overline: string;
  titleLead: string;
  titleEm: string;
  updated: string;
  sections: LegalSection[];
}

/**
 * The legal and company pages: privacy, terms, trust, safety, help, contact,
 * cookies and about.
 *
 * Every word these pages render lives here, in both languages. They are the
 * pages an Arabic reader is most likely to judge the product by, and they used
 * to be hardcoded English inside each page file, so /ar served English
 * paragraphs that the RTL layout then right-aligned.
 */
export interface LegalCopy {
  privacy: LegalDocumentCopy;
  terms: LegalDocumentCopy;
  trust: {
    overline: string;
    titleLead: string;
    titleEm: string;
    intro: string;
    pillars: LegalPillar[];
  };
  safety: {
    overline: string;
    titleLead: string;
    titleEm: string;
    intro: string;
    pillars: LegalPillar[];
  };
  help: {
    overline: string;
    titleLead: string;
    titleEm: string;
    intro: string;
    faqHeading: string;
    faqs: LegalFaq[];
    stillNeedHelp: string;
  };
  contact: {
    overline: string;
    titleLead: string;
    titleEm: string;
    body: string;
    badge: string;
  };
  cookies: {
    overline: string;
    titleLead: string;
    titleEm: string;
    paragraphs: string[];
  };
  about: {
    overline: string;
    titleLead: string;
    titleEm: string;
    intro: string;
    stats: LegalStat[];
    valuesOverline: string;
    values: LegalValue[];
  };
}

export interface PiSignInCopy {
  title: string;
  retry: string;
  failure: Record<PiSignInFailure, string>;
}

/**
 * The forms a counted noun takes. `one`/`other` cover English; `two` and `few`
 * are the Arabic dual and plural (3-10), which `countLabel` picks by rule.
 */
export interface CountForms {
  one: string;
  other: string;
  two?: string;
  few?: string;
}

/**
 * Copy for a hotel detail page: every string the page renders, including the
 * aria-labels and the props it passes to the review components. Written out in
 * both languages the app serves.
 */
export interface HotelDetailCopy {
  loading: string;
  notFoundTitle: string;
  backToHotels: string;
  closedTitle: string;
  closedBody: string;
  closedBack: string;
  breadcrumbHotels: string;
  breadcrumbCityFallback: string;
  share: string;
  galleryHint: string;
  imageAltTemplate: string;
  reviewsCountTemplate: string;
  starRatingTemplate: string;
  about: string;
  amenities: string;
  selectRoom: string;
  roomTypeGroup: string;
  decreaseLabelTemplate: string;
  increaseLabelTemplate: string;
  valueLabelTemplate: string;
  counts: {
    night: CountForms;
    room: CountForms;
    guest: CountForms;
    bed: CountForms;
  };
  guestsUpToTemplate: string;
  perNight: string;
  perNightSlash: string;
  guestReviews: string;
  reviewsEmptyHint: string;
  bookYourStay: string;
  checkIn: string;
  checkOut: string;
  guests: string;
  rooms: string;
  capacityTemplate: string;
  capacityNoRoomTemplate: string;
  serviceFee: string;
  finalTotal: string;
  finalTotalNote: string;
  noPrice: string;
  bookNow: string;
  bookNowWithAmountTemplate: string;
  paySecurely: string;
  cancellation: string;
  from: string;
  selectDates: string;
  favAdd: string;
  favRemove: string;
  errorTitle: string;
  errorLoad: string;
  signInToSave: string;
  somethingWrong: string;
  savedFav: string;
  removedFav: string;
  linkCopied: string;
  required: string;
  selectDatesError: string;
}

/** Copy for the Pi payment flow, including the progress list the user watches. */
export interface PaymentFlowCopy {
  summary: string;
  hotel: string;
  checkIn: string;
  checkOut: string;
  total: string;
  payWithPi: string;
  stepConnect: string;
  stepCreate: string;
  stepWait: string;
  stepApprove: string;
  stepComplete: string;
  processing: string;
  payButtonTemplate: string;
  openInPiBrowser: string;
  successLead: string;
  successEmphasis: string;
  redirecting: string;
  paymentFailed: string;
  securedByPi: string;
  errNoPiBrowser: string;
  errCouldNotStartStatus: string;
  errCouldNotStart: string;
  errCancelled: string;
  errCouldNotComplete: string;
}

/** Copy for the reviews list under a hotel, attraction or restaurant. */
export interface ReviewsCopy {
  write: string;
  loading: string;
  loadError: string;
  retry: string;
  empty: string;
  guest: string;
  verified: string;
  ratingTemplate: string;
}

/** Copy for the write-a-review modal. */
export interface ReviewModalCopy {
  title: string;
  rating: string;
  titleOptional: string;
  titlePlaceholder: string;
  comment: string;
  commentPlaceholder: string;
  charsTemplate: string;
  submitting: string;
  submit: string;
  selectRating: string;
  commentTooShort: string;
  submitFailed: string;
  success: string;
  genericError: string;
  close: string;
  starTemplate: string;
}

export interface Translations {
  piSignIn: PiSignInCopy;
  // Nav
  nav: {
    hotels: string;
    attractions: string;
    restaurants: string;
    cities: string;
    favorites: string;
    profile: string;
    aiAssistant: string;
    signIn: string;
    signUp: string;
    dashboard: string;
    signOut: string;
  };
  // Header (logo subtitle, Pi Network pill, notification panel, live ticker)
  header: {
    subtitle: string;
    piNetwork: string;
    piConnected: string;
    notifTitle: string;
    notifMarkAllRead: string;
    notifEmpty: string;
  };
  // Bottom mobile navigation (5 tabs)
  bottomNav: {
    home: string;
    explore: string;
    plan: string;
    ai: string;
    saved: string;
    me: string;
  };
  // Hero
  hero: {
    tag: string;
    heading1: string;
    heading2: string;
    heading3: string;
    subheading: string;
    searchPlaceholder: {
      hotels: string;
      attractions: string;
      restaurants: string;
      ai: string;
    };
    search: string;
    stats: {
      countries: string;
      properties: string;
      travelers: string;
      payments: string;
    };
  };
  // Features
  features: {
    sectionTag: string;
    sectionTitle1: string;
    sectionTitle2: string;
    items: Array<{ title: string; desc: string }>;
  };
  // Popular Destinations
  destinations: {
    sectionTag: string;
    sectionTitle1: string;
    sectionTitle2: string;
    viewAll: string;
  };
  // How It Works
  howItWorks: {
    sectionTag: string;
    sectionTitle1: string;
    sectionTitle2: string;
    steps: Array<{ num: string; title: string; desc: string }>;
    stats: {
      bookingTime: string;
      bookingTimeLabel: string;
      hiddenFees: string;
      hiddenFeesLabel: string;
      support: string;
      supportLabel: string;
    };
  };
  // Pi Integration
  piIntegration: {
    sectionTag: string;
    sectionTitle: string;
    subheading: string;
    pillars: Array<{ title: string; desc: string }>;
    steps: string[];
    connectBtn: string;
    stats: Array<{ suffix: string; label: string }>;
  };
  // Footer
  footer: {
    description: string;
    sections: {
      explore: string;
      account: string;
      company: string;
      legal: string;
    };
    companyLinks: string[];
    legalLinks: string[];
    newsletter: {
      tag: string;
      desc: string;
      placeholder: string;
      btn: string;
    };
    copyright: string;
    poweredBy: string;
    piNotice: string;
    aiPowered: string;
  };
  // Homepage (hero, search widget, section headers — previously hardcoded ar/en only)
  home: {
    badge: string;
    heroPart1: string; heroPart1Em: boolean;
    heroPart2: string; heroPart2Em: boolean;
    heroPart3: string; heroPart3Em: boolean;
    heroPart4: string; heroPart4Em: boolean;
    subtitle: string;
    statDestinations: string;
    statHotels: string;
    statTravelers: string;
    statLanguages: string;
    tabHotels: string;
    tabFlights: string;
    tabPackages: string;
    tabVisa: string;
    soon: string;
    destinationLabel: string;
    destinationPlaceholder: string;
    datesLabel: string;
    selectDates: string;
    guestsLabel: string;
    guestsValue: string;
    searchBtn: string;
    flashDeals: string;
    exchangeRates: string;
    popularDestinations: string;
    viewAll: string;
    topHotels: string;
    travelerReviews: string;
    more: string;
    phase2Features: string;
    exclusiveToVa: string;
    priceDrop: string;
    freeCancel: string;
    instantConfirm: string;
    bookNow: string;
    fromPrefix: string;
    perNight: string;
    categories: string[];
  };
  // Profile page
  profile: {
    title: string;
    menuBookings: string;
    menuPayments: string;
    menuSettings: string;
    /** Admin-only entry. Optional: only en and ar carry it today. */
    menuAdminRefunds?: string;
    menuSaved: string;
    guestName: string;
    welcomeBack: string;
    signInPrompt: string;
    signOut: string;
    signInRegister: string;
  };
  // Favorites page
  favorites: {
    emptyTitle: string;
    emptySub: string;
    emptyBtn: string;
    removeSaved: string;
    /** Shown on a saved card whose detail page answers 404 (detail-availability.ts). */
    detailUnavailable: string;
  };
  // Phase 2 Features (AI Packing List, Destination Compare, Group Trip, Price Calendar)
  phase2: {
    packTitle: string;
    packSub: string;
    packDestPlaceholder: string;
    days: string;
    packGenerate: string;
    packGenerating: string;
    packReadyTemplate: string;
    packError: string;
    packStyles: string[];
    cmpTitle: string;
    cmpSub: string;
    cmpNow: string;
    cmpAnalyzing: string;
    cmpWinnerTemplate: string;
    cmpCriteria: string;
    cmpPrice: string;
    cmpWeather: string;
    cmpFood: string;
    cmpBeaches: string;
    cmpCulture: string;
    cmpSafety: string;
    groupTitle: string;
    groupSub: string;
    memberName: string;
    add: string;
    destination: string;
    planGroupTrip: string;
    groupPlanning: string;
    perPerson: string;
    defaultMembers: string[];
    calTitle: string;
    calSub: string;
    openCalendar: string;
    cheap: string;
    mid: string;
    high: string;
    weekdayAbbrev: string[];
    monthNames: string[];
  };
  // Search page
  search: {
    overline: string;
    titlePlain: string;
    titleEm: string;
    placeholder: string;
    searchBtn: string;
    startTitle: string;
    startSub: string;
    resultsTemplate: string;
    noResultsTemplate: string;
    nothingFoundTitle: string;
    nothingFoundSub: string;
    foundTemplate: string;
    perNightUnit: string;
    entryUnit: string;
  };
  // Common
  common: {
    bookNow: string;
    viewAll: string;
    perNight: string;
    perPerson: string;
    freeEntry: string;
    loading: string;
    notFound: string;
    search: string;
    filters: string;
    apply: string;
    reset: string;
    back: string;
    share: string;
    save: string;
    close: string;
    next: string;
    prev: string;
    reviews: string;
    writeReview: string;
    featured: string;
    popular: string;
    comingSoon: string;
  };
  // Pages
  pages: {
    about: { title: string; subtitle: string };
    hotels: { title: string; subtitle: string; searchPlaceholder: string };
    attractions: { title: string; subtitle: string; searchPlaceholder: string };
    restaurants: { title: string; subtitle: string; searchPlaceholder: string };
    bookings: {
      title: string;
      empty: string;
      emptyDesc: string;
      overline: string;
      titleEm: string;
      emptyHint: string;
      exploreAttractions: string;
      cancel: string;
      cancelling: string;
      requestRefund: string;
      requesting: string;
      refundConfirm: string;
      cancelError: string;
      cancelFailed: string;
    };
    dashboard: {
      title: string;
      greeting: string;
      overline: string;
      welcomeTemplate: string;
      loading: string;
      statBookings: string;
      statReviews: string;
      statFavorites: string;
      recentBookings: string;
      quickActions: string;
      findHotels: string;
      myBookings: string;
      emptyTitle: string;
      emptyDesc: string;
      testnetLink: string;
    };
    wallet: {
      title: string;
      connect: string;
      connectDesc: string;
      noBrowser: string;
      overline: string;
      titleEm: string;
      piBrowserDesc: string;
      connecting: string;
      piUserLabel: string;
      piAccount: string;
      activePayment: string;
      paymentHistory: string;
      noTransactions: string;
      noTransactionsDesc: string;
    };
  };
  // Account pages (dashboard, bookings, profile, wallet)
  account: {
    signInTitle: string;
    signInDesc: string;
    signInCta: string;
    loadErrorTitle: string;
    loadErrorDesc: string;
    retry: string;
    unknown: string;
    exploreHotels: string;
    statusConfirmed: string;
    statusPending: string;
    statusApproved: string;
    statusCompleted: string;
    statusCancelled: string;
    statusFailed: string;
    statusRefundRequested: string;
    typeHotel: string;
    typeAttraction: string;
    typeRestaurant: string;
  };
  // Legal and company pages (privacy, terms, trust, safety, help, contact,
  // about). Written in both languages the app serves. fr/es/de/zh/ja/ru reuse
  // the English block, as they reuse English everywhere else today
  // (src/lib/i18n/locales.ts).
  legal: LegalCopy;
  // Hotel detail, payment flow, reviews and the review modal. Written in both
  // languages; the other six locales reuse the English block.
  hotelDetail: HotelDetailCopy;
  paymentFlow: PaymentFlowCopy;
  reviews: ReviewsCopy;
  reviewModal: ReviewModalCopy;
}

export const translations: Record<Locale, Translations> = { en, ar };

export function useTranslations(locale: string): Translations {
  return translations[(locale as Locale)] || translations.en;
}

export function t(locale: string): Translations {
  return translations[(locale as Locale)] || translations.en;
}

/**
 * The legal and company copy for a locale. Read it through here rather than
 * off a Translations object, so an unknown locale gets English instead of
 * undefined.
 */
export function legalCopy(locale: string): LegalCopy {
  return (translations[(locale as Locale)] || translations.en).legal;
}
