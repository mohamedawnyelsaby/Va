// PATH: src/lib/i18n/translations.ts
// Complete translations for all supported locales

export type Locale = 'en' | 'ar' | 'fr' | 'es' | 'de' | 'zh' | 'ja' | 'ru';

export interface Translations {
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
  // Live ticker items shown under the header. Use **text** for the
  // highlighted (gold) segment, e.g. "Cheapest Tokyo flight today: **$420**".
  ticker: string[];
  // Bottom mobile navigation (6 tabs)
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
    aiFeatures: string;
    phase2Features: string;
    exclusiveToVa: string;
    priceDrop: string;
    freeCancel: string;
    instantConfirm: string;
    bookNow: string;
    fromPrefix: string;
    perNight: string;
    ticker: string[];
    categories: string[];
  };
  // Profile page
  profile: {
    title: string;
    menuBookings: string;
    menuPayments: string;
    menuSettings: string;
    menuSaved: string;
    guestName: string;
    welcomeBack: string;
    signInPrompt: string;
    signOut: string;
    signInRegister: string;
    loyalty: string;
    goldMember: string;
    points: string;
    earnPoints: string;
  };
  // Favorites page
  favorites: {
    emptyTitle: string;
    emptySub: string;
    emptyBtn: string;
    removeSaved: string;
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
    totalBudget: string;
    planGroupTrip: string;
    groupPlanning: string;
    costSplitTemplate: string;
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
  // AI Feature Cards (Mood Concierge, Visa Checker, Predictive Pricing, Voice Translation, Budget Planner, Carbon Tracker)
  aiCards: {
    langName: string;
    moodTitle: string;
    moodSub: string;
    moodPlaceholder: string;
    discover: string;
    moodFinding: string;
    moodError: string;
    visaTitle: string;
    visaSub: string;
    yourPassport: string;
    destinationLabel: string;
    checkVisa: string;
    visaDisclaimer: string;
    visaChecking: string;
    visaError: string;
    priceTitle: string;
    priceSub: string;
    predict: string;
    priceAnalyzing: string;
    priceErrorTemplate: string;
    voiceTitle: string;
    voiceSub: string;
    speak: string;
    translatePlaceholder: string;
    translateBtn: string;
    translationPlaceholder: string;
    translating: string;
    translateError: string;
    budgetTitle: string;
    budgetSub: string;
    budgetPlaceholder: string;
    plan: string;
    enterBudgetPrompt: string;
    budgetAnalyzing: string;
    budgetError: string;
    carbonTitle: string;
    carbonSub: string;
    from: string;
    to: string;
    economy: string;
    business: string;
    firstClass: string;
    calculate: string;
    kgCO2: string;
    trees: string;
    offset: string;
    enterTripPrompt: string;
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
}

const en: Translations = {
  nav: {
    hotels: 'Hotels',
    attractions: 'Attractions',
    restaurants: 'Restaurants',
    cities: 'Cities',
    favorites: 'Favorites',
    profile: 'Profile',
    aiAssistant: 'AI Assistant',
    signIn: 'Sign In',
    signUp: 'Sign Up',
    dashboard: 'Dashboard',
    signOut: 'Sign Out',
  },
  header: {
    subtitle: 'World-Class Travel Platform',
    piNetwork: 'Pi Network',
    piConnected: 'Connected',
    notifTitle: 'Notifications',
    notifMarkAllRead: 'Mark all as read',
    notifEmpty: 'No new notifications',
  },
  ticker: [
    '✈️ Cheapest Tokyo flight today: **$420** from Cairo',
    '🏨 **Burj Al Arab** Dubai: 35% off this week',
    '🌡️ Maldives now: **29°C ☀️** — perfect travel time',
    '🛂 Turkey visa-free for **90 countries** on arrival',
    '💰 Best deal: Bali 7 days from **$1,200**',
    '🌍 **Va Travel** now available in 180+ countries',
  ],
  bottomNav: {
    home: 'Home',
    explore: 'Explore',
    plan: 'Plan',
    ai: 'AI',
    saved: 'Saved',
    me: 'Me',
  },
  hero: {
    tag: 'Pi-Powered · AI-First · Global',
    heading1: 'The World',
    heading2: 'Awaits',
    heading3: 'You',
    subheading: 'Discover extraordinary destinations. Book with Pi. AI-curated experiences for the discerning traveller.',
    searchPlaceholder: {
      hotels: 'Search hotels…',
      attractions: 'Search attractions…',
      restaurants: 'Search restaurants…',
      ai: 'Ask AI anything…',
    },
    search: 'Search',
    stats: {
      countries: 'Countries',
      properties: 'Properties',
      travelers: 'Travelers',
      payments: 'Pi Payments',
    },
  },
  features: {
    sectionTag: 'Why Va Travel',
    sectionTitle1: 'Travel',
    sectionTitle2: 'Reimagined',
    items: [
      { title: 'AI-Curated Travel', desc: 'Personalised recommendations powered by Claude AI, learning your preferences for every journey.' },
      { title: 'Global Reach', desc: '180+ countries, 50,000+ properties, and millions of experiences available at your fingertips.' },
      { title: 'Pi Payments', desc: 'Seamlessly book hotels, tours, and dining using Pi Network — the future of travel payments.' },
      { title: 'Verified Listings', desc: 'Every property and attraction is manually reviewed to ensure the highest quality standards.' },
      { title: 'Instant Booking', desc: 'Real-time availability and confirmed reservations in seconds, no waiting required.' },
      { title: 'Concierge Support', desc: '24/7 multilingual support from human experts and AI to handle every travel request.' },
    ],
  },
  destinations: {
    sectionTag: 'Popular Destinations',
    sectionTitle1: 'Where Will You',
    sectionTitle2: 'Go?',
    viewAll: 'View All',
  },
  howItWorks: {
    sectionTag: 'How It Works',
    sectionTitle1: 'Four Steps to',
    sectionTitle2: 'Adventure',
    steps: [
      { num: '01', title: 'Create Account', desc: 'Sign up with your Pi Wallet in seconds. No credit card required.' },
      { num: '02', title: 'Discover', desc: 'Browse AI-curated hotels, restaurants, and attractions worldwide.' },
      { num: '03', title: 'Book with Pi', desc: "Pay seamlessly using Pi Network — the world's most accessible crypto." },
      { num: '04', title: 'Travel & Earn', desc: 'Enjoy your trip and earn Pi rewards for every booking and review.' },
    ],
    stats: {
      bookingTime: '< 60s',
      bookingTimeLabel: 'Average booking time',
      hiddenFees: '0%',
      hiddenFeesLabel: 'Hidden fees',
      support: '24/7',
      supportLabel: 'Support available',
    },
  },
  piIntegration: {
    sectionTag: 'Pi Network Integration',
    sectionTitle: 'Pay with Pi',
    subheading: 'Va Travel is one of the first luxury travel platforms natively integrated with Pi Network payments.',
    pillars: [
      { title: 'Earn Pi Rewards', desc: 'Receive Pi for every booking, review, and referral you make on the platform.' },
      { title: 'Secure Payments', desc: 'Pi Network blockchain ensures every transaction is transparent and tamper-proof.' },
      { title: 'Global Acceptance', desc: 'Use Pi at thousands of verified properties and experiences worldwide.' },
      { title: 'Growing Ecosystem', desc: "Be part of the world's largest crypto community with 47M+ active users." },
    ],
    steps: [
      'Connect your Pi Wallet to your Va Travel account.',
      'Browse and select from thousands of verified listings.',
      'Confirm your booking — pay instantly with Pi.',
      'Travel, earn rewards, and leave verified reviews.',
    ],
    connectBtn: 'Connect Pi Wallet',
    stats: [
      { suffix: 'M+', label: 'Pi Users' },
      { suffix: '+', label: 'Countries' },
      { suffix: '%', label: 'Transaction Fees' },
      { suffix: '%', label: 'Blockchain Secured' },
    ],
  },
  footer: {
    description: 'AI-powered global travel platform built on the Pi Network. Book, explore, and earn Pi rewards.',
    sections: { explore: 'Explore', account: 'Account', company: 'Company', legal: 'Legal' },
    companyLinks: ['About', 'Blog', 'Careers', 'Press', 'Contact'],
    legalLinks: ['Privacy', 'Terms', 'Cookies', 'Trust & Safety', 'Help Center'],
    newsletter: {
      tag: 'Travel Updates',
      desc: 'Get exclusive Pi rewards and destination news.',
      placeholder: 'your@email.com',
      btn: 'Subscribe',
    },
    copyright: 'Va Travel. All rights reserved.',
    poweredBy: 'Powered by π Pi Network',
    aiPowered: 'AI-Powered',
  },
  profile: {
    title: 'Profile',
    menuBookings: 'My Bookings',
    menuPayments: 'Payments & Wallet',
    menuSettings: 'Settings',
    menuSaved: 'Saved Places',
    guestName: 'Guest Traveler',
    welcomeBack: 'Welcome back',
    signInPrompt: 'Sign in to unlock all features',
    signOut: 'Sign Out',
    signInRegister: 'Sign In / Register',
    loyalty: 'Loyalty',
    goldMember: 'Gold Member',
    points: 'points',
    earnPoints: 'Book to start earning points',
  },
  favorites: {
    emptyTitle: 'No saved places yet',
    emptySub: 'Tap ❤️ on any destination on the home page to save it here',
    emptyBtn: 'Explore destinations',
    removeSaved: 'Remove from saved',
  },
  phase2: {
    packTitle: 'AI Packing List',
    packSub: 'Tell AI your destination — get a personalized packing list.',
    packDestPlaceholder: 'Destination (e.g. Bali)',
    days: 'days',
    packGenerate: 'Generate Packing List',
    packGenerating: 'Generating your list…',
    packReadyTemplate: '✓ List ready for your {days}-day trip to {dest}',
    packError: 'Could not generate the list right now. Please try again.',
    packStyles: ['🏖️ Beach', '🏙️ City', '🏔️ Mountain', '💼 Business'],
    cmpTitle: 'Destination Compare',
    cmpSub: 'Compare two destinations side by side.',
    cmpNow: 'Compare Now',
    cmpAnalyzing: 'Analyzing both destinations…',
    cmpWinnerTemplate: '🏆 {winner} offers better overall value based on price.',
    cmpCriteria: 'Criteria',
    cmpPrice: '💰 Price/night',
    cmpWeather: '🌡️ Weather',
    cmpFood: '🍽️ Food',
    cmpBeaches: '🏖️ Beaches',
    cmpCulture: '🏛️ Culture',
    cmpSafety: '🛡️ Safety',
    groupTitle: 'Group Trip Planner',
    groupSub: 'Add group members — split costs fairly.',
    memberName: 'Member name',
    add: 'Add',
    destination: 'Destination',
    totalBudget: 'Total budget $',
    planGroupTrip: 'Plan Group Trip',
    groupPlanning: 'Planning your group trip…',
    costSplitTemplate: '✓ Cost split: ${amount}/person.',
    perPerson: 'Per person',
    defaultMembers: ['Ahmed', 'Sarah'],
    calTitle: 'Smart Price Calendar',
    calSub: 'See the cheapest dates on the calendar.',
    openCalendar: 'Open Calendar',
    cheap: 'Cheap',
    mid: 'Mid',
    high: 'High',
    weekdayAbbrev: ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'],
    monthNames: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  },
  aiCards: {
    langName: 'English',
    moodTitle: 'Emotional AI Concierge',
    moodSub: 'Tell me how you feel — AI finds your perfect destination.',
    moodPlaceholder: 'Or describe your mood freely…',
    discover: 'Discover',
    moodFinding: 'Finding your perfect destination…',
    moodError: 'Could not reach the AI service. Please try again.',
    visaTitle: 'Smart Visa Checker',
    visaSub: 'Instantly know visa requirements for any passport & destination.',
    yourPassport: 'Your passport',
    destinationLabel: 'Destination',
    checkVisa: 'Check Visa',
    visaDisclaimer: 'AI estimate, may not be current — verify with the embassy before traveling.',
    visaChecking: 'Checking visa requirements…',
    visaError: 'Could not reach the AI service.',
    priceTitle: 'Predictive Pricing AI',
    priceSub: '30-day price forecast with AI-generated booking advice.',
    predict: 'Predict',
    priceAnalyzing: 'Analyzing price patterns…',
    priceErrorTemplate: 'Best booking window: day {bestIdx} — save up to {saving}%.',
    voiceTitle: 'Voice AI + Translation',
    voiceSub: 'Speak or type — AI translates instantly.',
    speak: 'Speak',
    translatePlaceholder: 'Or type text to translate…',
    translateBtn: 'Translate',
    translationPlaceholder: 'Translation will appear here.',
    translating: 'Translating…',
    translateError: 'Translation unavailable right now.',
    budgetTitle: 'AI Budget Planner',
    budgetSub: 'Enter your budget — AI allocates it smartly.',
    budgetPlaceholder: 'Your budget in USD',
    plan: 'Plan',
    enterBudgetPrompt: 'Enter your budget to see the breakdown',
    budgetAnalyzing: 'Analyzing…',
    budgetError: 'Could not reach the AI service.',
    carbonTitle: 'Carbon Footprint Tracker',
    carbonSub: "Calculate your trip's emissions and offset them.",
    from: 'From',
    to: 'To',
    economy: 'Economy ✈️',
    business: 'Business 🎩',
    firstClass: 'First Class 👑',
    calculate: 'Calculate',
    kgCO2: 'kg CO₂',
    trees: 'Trees',
    offset: 'Offset',
    enterTripPrompt: 'Enter your trip to calculate its footprint',
  },
  search: {
    overline: 'Search',
    titlePlain: 'Search',
    titleEm: 'Results',
    placeholder: 'Search everything...',
    searchBtn: 'Search',
    startTitle: 'Start Searching',
    startSub: 'Type a destination, hotel name, or attraction above.',
    resultsTemplate: '{count} results for "{query}"',
    noResultsTemplate: 'No results found for "{query}"',
    nothingFoundTitle: 'Nothing Found',
    nothingFoundSub: 'Try a different search term.',
    foundTemplate: '{count} found',
    perNightUnit: '/ NIGHT',
    entryUnit: 'ENTRY',
  },
  home: {
    badge: 'Real AI · Real Bookings · Pay with Pi',
    heroPart1: 'Travel', heroPart1Em: true,
    heroPart2: 'Smarter.', heroPart2Em: false,
    heroPart3: 'Live', heroPart3Em: true,
    heroPart4: 'Bolder.', heroPart4Em: false,
    subtitle: 'AI-powered planning, real-time prices, seamless end-to-end booking — the most complete travel platform in the world.',
    statDestinations: 'Destinations',
    statHotels: 'Hotels',
    statTravelers: 'Travelers',
    statLanguages: 'Languages',
    tabHotels: 'Hotels',
    tabFlights: 'Flights',
    tabPackages: 'Packages',
    tabVisa: 'Visa',
    soon: 'Soon',
    destinationLabel: 'Destination',
    destinationPlaceholder: 'Where to?',
    datesLabel: 'Dates',
    selectDates: 'Select dates',
    guestsLabel: 'Guests',
    guestsValue: '2 Adults · 1 Room',
    searchBtn: 'Search with AI',
    flashDeals: 'Flash Deals',
    exchangeRates: 'Live Exchange Rates',
    popularDestinations: 'Popular Destinations',
    viewAll: 'View all →',
    topHotels: 'Top Rated Hotels',
    travelerReviews: 'Traveler Reviews',
    more: 'More →',
    aiFeatures: 'Exclusive AI Features',
    phase2Features: 'Phase 2 Features',
    exclusiveToVa: 'Exclusive to Va Travel',
    priceDrop: 'Price Drop',
    freeCancel: 'Free cancel',
    instantConfirm: 'Instant confirm',
    bookNow: 'Book →',
    fromPrefix: 'From ',
    perNight: '/night',
    ticker: [
      '✈️ Cheapest Tokyo flight today: <strong>$420</strong> from Cairo',
      '🏨 <strong>Burj Al Arab</strong> Dubai: 35% off this week',
      '🌡️ Maldives now: <strong>29°C ☀️</strong> — perfect travel time',
      '🛂 Turkey visa-free for <strong>90 countries</strong> on arrival',
      '💰 Best deal: Bali 7 days from <strong>$1,200</strong>',
      '🌍 <strong>Va Travel</strong> now available in 180+ countries',
    ],
    categories: ['🔥 Trending', '🏖️ Beaches', '🏔️ Mountains', '🏙️ Cities', '🌿 Nature', '🎭 Culture', '🍽️ Culinary'],
  },
  common: {
    bookNow: 'Book Now',
    viewAll: 'View All',
    perNight: '/night',
    perPerson: 'Per Person',
    freeEntry: 'Free Entry',
    loading: 'Loading',
    notFound: 'Not Found',
    search: 'Search',
    filters: 'Filters',
    apply: 'Apply',
    reset: 'Reset',
    back: 'Back',
    share: 'Share',
    save: 'Save',
    close: 'Close',
    next: 'Next',
    prev: 'Prev',
    reviews: 'Reviews',
    writeReview: 'Write Review',
    featured: 'Featured',
    popular: 'Popular',
    comingSoon: 'Coming Soon',
  },
  pages: {
    about: { title: 'About Va Travel', subtitle: 'Our Story' },
    hotels: { title: 'Find Your Perfect Hotel', subtitle: 'Explore', searchPlaceholder: 'Search hotels, cities...' },
    attractions: { title: 'Amazing Attractions', subtitle: 'Discover', searchPlaceholder: 'Search attractions...' },
    restaurants: { title: 'Discover Great Restaurants', subtitle: 'Dining', searchPlaceholder: 'Search restaurants, cuisines...' },
    bookings: {
      title: 'My Bookings',
      empty: 'No Bookings Yet',
      emptyDesc: 'Your upcoming trips will appear here.',
      overline: 'Account',
      titleEm: 'Bookings',
      emptyHint: 'Start exploring destinations and make your first booking.',
      exploreAttractions: 'Attractions',
      cancel: 'Cancel',
      cancelling: 'Cancelling…',
      requestRefund: 'Request Refund',
      requesting: 'Requesting…',
      refundConfirm: 'Request a refund for this booking? This is processed manually and may take a few days.',
      cancelError: 'This booking can no longer be cancelled.',
      cancelFailed: 'Failed to cancel booking.',
    },
    dashboard: {
      title: 'Dashboard',
      greeting: 'Welcome',
      overline: 'Dashboard',
      welcomeTemplate: 'Welcome, {name}',
      loading: 'Loading Dashboard',
      statBookings: 'Total Bookings',
      statReviews: 'Reviews Written',
      statFavorites: 'Saved Places',
      recentBookings: 'Recent Bookings',
      quickActions: 'Quick Actions',
      findHotels: 'Find Hotels',
      myBookings: 'My Bookings',
      emptyTitle: 'No Bookings Yet',
      emptyDesc: 'Start exploring and book your first trip.',
      testnetLink: 'A2U Test (Testnet)',
    },
    wallet: {
      title: 'My Wallet',
      connect: 'Connect Pi Wallet',
      connectDesc: 'Sign in with Pi to see your payment history.',
      noBrowser: 'Pi Browser Required',
      overline: 'Pi Network',
      titleEm: 'Wallet',
      piBrowserDesc: 'Please open Va Travel in Pi Browser to access your wallet.',
      connecting: 'Connecting…',
      piUserLabel: 'Pi Network User',
      piAccount: 'Pi Network Account',
      activePayment: 'Active Payment',
      paymentHistory: 'Payment History',
      noTransactions: 'No Transactions',
      noTransactionsDesc: 'Your Pi payments will appear here after your first booking.',
    },
  },
  account: {
    signInTitle: 'Sign in to continue',
    signInDesc: 'This page shows your own account: your bookings and the places you saved. Sign in and everything will be here.',
    signInCta: 'Sign In',
    loadErrorTitle: 'This page did not load',
    loadErrorDesc: 'The request failed. Nothing was changed. Try again in a moment.',
    retry: 'Try Again',
    unknown: '—',
    exploreHotels: 'Explore Hotels',
    statusConfirmed: 'Confirmed',
    statusPending: 'Pending',
    statusApproved: 'Approved',
    statusCompleted: 'Completed',
    statusCancelled: 'Cancelled',
    statusFailed: 'Failed',
    statusRefundRequested: 'Refund Requested',
    typeHotel: 'Hotel',
    typeAttraction: 'Attraction',
    typeRestaurant: 'Restaurant',
  },
};

const ar: Translations = {
  nav: {
    hotels: 'الفنادق',
    attractions: 'المعالم',
    restaurants: 'المطاعم',
    cities: 'المدن',
    favorites: 'المفضلة',
    profile: 'الملف الشخصي',
    aiAssistant: 'مساعد الذكاء الاصطناعي',
    signIn: 'تسجيل الدخول',
    signUp: 'إنشاء حساب',
    dashboard: 'لوحة التحكم',
    signOut: 'تسجيل الخروج',
  },
  header: {
    subtitle: 'المنصة العالمية للسفر',
    piNetwork: 'شبكة Pi',
    piConnected: 'متصل',
    notifTitle: 'الإشعارات',
    notifMarkAllRead: 'تحديد الكل كمقروء',
    notifEmpty: 'لا توجد إشعارات جديدة',
  },
  ticker: [
    '✈️ أرخص رحلة لطوكيو اليوم: **$420** من القاهرة',
    '🏨 **فندق برج العرب** دبي: خصم 35% هذا الأسبوع',
    '🌡️ طقس المالديف الآن: **29°C ☀️**',
    '🛂 تأشيرة تركيا مجانية لـ **90 دولة**',
    '💰 بالي 7 أيام بـ **$1,200** — أفضل عرض الشهر',
    '🌍 **Va Travel** متاح الآن في 180+ دولة',
  ],
  bottomNav: {
    home: 'الرئيسية',
    explore: 'استكشف',
    plan: 'خطط',
    ai: 'AI',
    saved: 'محفوظ',
    me: 'أنا',
  },
  hero: {
    tag: 'مدعوم بـ Pi · الذكاء الاصطناعي أولاً · عالمي',
    heading1: 'العالم',
    heading2: 'ينتظرك',
    heading3: '',
    subheading: 'اكتشف وجهات استثنائية. احجز بـ Pi. تجارب مُختارة بالذكاء الاصطناعي للمسافر الراقي.',
    searchPlaceholder: {
      hotels: 'ابحث عن فنادق…',
      attractions: 'ابحث عن معالم…',
      restaurants: 'ابحث عن مطاعم…',
      ai: 'اسأل الذكاء الاصطناعي…',
    },
    search: 'بحث',
    stats: {
      countries: 'دولة',
      properties: 'عقار',
      travelers: 'مسافر',
      payments: 'مدفوعات Pi',
    },
  },
  features: {
    sectionTag: 'لماذا Va Travel',
    sectionTitle1: 'السفر',
    sectionTitle2: 'يُعاد تشكيله',
    items: [
      { title: 'سفر بالذكاء الاصطناعي', desc: 'توصيات مخصصة مدعومة بـ Claude AI، تتعلم تفضيلاتك في كل رحلة.' },
      { title: 'وصول عالمي', desc: 'أكثر من 180 دولة، 50,000+ عقار، وملايين التجارب في متناول يدك.' },
      { title: 'الدفع بـ Pi', desc: 'احجز الفنادق والجولات والمطاعم بسلاسة باستخدام شبكة Pi — مستقبل مدفوعات السفر.' },
      { title: 'قوائم موثّقة', desc: 'كل عقار ومعلم يُراجع يدوياً لضمان أعلى معايير الجودة.' },
      { title: 'حجز فوري', desc: 'توفر في الوقت الفعلي وحجوزات مؤكدة في ثوانٍ، دون انتظار.' },
      { title: 'دعم الكونسيرج', desc: 'دعم متعدد اللغات على مدار الساعة من خبراء بشريين وذكاء اصطناعي.' },
    ],
  },
  destinations: {
    sectionTag: 'الوجهات الشائعة',
    sectionTitle1: 'إلى أين ستذهب',
    sectionTitle2: 'اليوم؟',
    viewAll: 'عرض الكل',
  },
  howItWorks: {
    sectionTag: 'كيف يعمل',
    sectionTitle1: 'أربع خطوات نحو',
    sectionTitle2: 'المغامرة',
    steps: [
      { num: '٠١', title: 'أنشئ حسابك', desc: 'سجّل بمحفظة Pi في ثوانٍ. لا بطاقة ائتمانية مطلوبة.' },
      { num: '٠٢', title: 'اكتشف', desc: 'تصفّح فنادق ومطاعم ومعالم مُختارة بالذكاء الاصطناعي حول العالم.' },
      { num: '٠٣', title: 'احجز بـ Pi', desc: 'ادفع بسلاسة باستخدام شبكة Pi — العملة المشفرة الأكثر سهولة في العالم.' },
      { num: '٠٤', title: 'سافر واكسب', desc: 'استمتع برحلتك واكسب مكافآت Pi مقابل كل حجز وتقييم.' },
    ],
    stats: {
      bookingTime: '< 60ث',
      bookingTimeLabel: 'متوسط وقت الحجز',
      hiddenFees: '٠٪',
      hiddenFeesLabel: 'رسوم مخفية',
      support: '٢٤/٧',
      supportLabel: 'دعم متاح',
    },
  },
  piIntegration: {
    sectionTag: 'تكامل شبكة Pi',
    sectionTitle: 'ادفع بـ Pi',
    subheading: 'Va Travel واحدة من أولى منصات السفر الراقية المتكاملة أصلاً مع مدفوعات شبكة Pi.',
    pillars: [
      { title: 'اكسب مكافآت Pi', desc: 'احصل على Pi مقابل كل حجز وتقييم وإحالة على المنصة.' },
      { title: 'مدفوعات آمنة', desc: 'تضمن بلوكتشين Pi أن كل معاملة شفافة ومحمية من التلاعب.' },
      { title: 'قبول عالمي', desc: 'استخدم Pi في آلاف العقارات والتجارب الموثقة حول العالم.' },
      { title: 'نظام بيئي متنامٍ', desc: 'كن جزءاً من أكبر مجتمع عملات مشفرة في العالم بأكثر من 47 مليون مستخدم.' },
    ],
    steps: [
      'اربط محفظة Pi بحساب Va Travel الخاص بك.',
      'تصفّح واختر من بين آلاف القوائم الموثقة.',
      'أكّد حجزك — ادفع فوراً بـ Pi.',
      'سافر، اكسب المكافآت، واترك تقييمات موثقة.',
    ],
    connectBtn: 'ربط محفظة Pi',
    stats: [
      { suffix: 'م+', label: 'مستخدمي Pi' },
      { suffix: '+', label: 'دولة' },
      { suffix: '٪', label: 'رسوم المعاملات' },
      { suffix: '٪', label: 'مؤمَّن بالبلوكتشين' },
    ],
  },
  footer: {
    description: 'منصة سفر عالمية مدعومة بالذكاء الاصطناعي مبنية على شبكة Pi. احجز واستكشف واكسب مكافآت Pi.',
    sections: { explore: 'استكشف', account: 'الحساب', company: 'الشركة', legal: 'قانوني' },
    companyLinks: ['من نحن', 'المدونة', 'الوظائف', 'الصحافة', 'تواصل معنا'],
    legalLinks: ['الخصوصية', 'الشروط', 'ملفات تعريف الارتباط', 'الثقة والأمان', 'مركز المساعدة'],
    newsletter: {
      tag: 'تحديثات السفر',
      desc: 'احصل على مكافآت Pi حصرية وأخبار الوجهات.',
      placeholder: 'بريدك@example.com',
      btn: 'اشترك',
    },
    copyright: 'Va Travel. جميع الحقوق محفوظة.',
    poweredBy: 'مدعوم من π شبكة Pi',
    aiPowered: 'مدعوم بالذكاء الاصطناعي',
  },
  profile: {
    title: 'الملف الشخصي',
    menuBookings: 'حجوزاتي',
    menuPayments: 'وسائل الدفع والمحفظة',
    menuSettings: 'الإعدادات',
    menuSaved: 'الأماكن المحفوظة',
    guestName: 'مسافر ضيف',
    welcomeBack: 'مرحباً بعودتك',
    signInPrompt: 'سجّل دخولك لتفعيل كل المميزات',
    signOut: 'تسجيل الخروج',
    signInRegister: 'تسجيل الدخول / إنشاء حساب',
    loyalty: 'الولاء',
    goldMember: 'عضو ذهبي',
    points: 'نقطة',
    earnPoints: 'ابدأ الحجز لكسب النقاط',
  },
  favorites: {
    emptyTitle: 'لا توجد أماكن محفوظة بعد',
    emptySub: 'اضغط ❤️ على أي وجهة في الصفحة الرئيسية لحفظها هنا',
    emptyBtn: 'استكشف الوجهات',
    removeSaved: 'إزالة من المحفوظات',
  },
  phase2: {
    packTitle: 'مولّد قائمة الحقيبة',
    packSub: 'أخبر الذكاء الاصطناعي بوجهتك — يولّد قائمة حزم مخصصة.',
    packDestPlaceholder: 'الوجهة (مثال: بالي)',
    days: 'أيام',
    packGenerate: 'توليد قائمة الحقيبة',
    packGenerating: 'يولّد الذكاء الاصطناعي قائمتك…',
    packReadyTemplate: '✓ قائمة جاهزة لرحلة {days} أيام في {dest}',
    packError: 'تعذر توليد القائمة الآن. حاول مرة أخرى.',
    packStyles: ['🏖️ شاطئ', '🏙️ مدينة', '🏔️ جبال', '💼 أعمال'],
    cmpTitle: 'مقارنة الوجهات',
    cmpSub: 'قارن بين وجهتين جنباً إلى جنب.',
    cmpNow: 'قارن الآن',
    cmpAnalyzing: 'يحلل الذكاء الاصطناعي الوجهتين…',
    cmpWinnerTemplate: '🏆 {winner} أفضل قيمة بشكل عام بناءً على السعر.',
    cmpCriteria: 'المعيار',
    cmpPrice: '💰 السعر/ليلة',
    cmpWeather: '🌡️ الطقس',
    cmpFood: '🍽️ المطبخ',
    cmpBeaches: '🏖️ الشواطئ',
    cmpCulture: '🏛️ الثقافة',
    cmpSafety: '🛡️ الأمان',
    groupTitle: 'مخطط الرحلات الجماعية',
    groupSub: 'أضف أعضاء المجموعة — وزّع التكاليف بعدالة.',
    memberName: 'اسم العضو',
    add: 'إضافة',
    destination: 'الوجهة',
    totalBudget: 'إجمالي الميزانية $',
    planGroupTrip: 'خطط الرحلة الجماعية',
    groupPlanning: 'يخطط الذكاء الاصطناعي رحلتكم…',
    costSplitTemplate: '✓ تقسيم التكلفة: {amount}$ للشخص.',
    perPerson: 'لكل شخص',
    defaultMembers: ['أحمد', 'سارة'],
    calTitle: 'تقويم الأسعار الذكي',
    calSub: 'اعرف أرخص التواريخ في التقويم.',
    openCalendar: 'فتح التقويم',
    cheap: 'رخيص',
    mid: 'متوسط',
    high: 'مرتفع',
    weekdayAbbrev: ['أح', 'إث', 'ثل', 'أر', 'خم', 'جم', 'سب'],
    monthNames: ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'],
  },
  aiCards: {
    langName: 'Arabic',
    moodTitle: 'مستشار AI العاطفي',
    moodSub: 'أخبرني كيف تشعر — يجد لك الذكاء الاصطناعي وجهتك المثالية.',
    moodPlaceholder: 'أو صف مزاجك بحرية…',
    discover: 'اكتشف',
    moodFinding: 'يبحث الذكاء الاصطناعي عن وجهتك المثالية…',
    moodError: 'تعذر الاتصال بالخدمة الآن. حاول مرة أخرى.',
    visaTitle: 'فاحص التأشيرة الذكي',
    visaSub: 'اعرف متطلبات التأشيرة فورياً لأي جواز سفر ووجهة.',
    yourPassport: 'جواز سفرك',
    destinationLabel: 'الوجهة',
    checkVisa: 'فحص التأشيرة',
    visaDisclaimer: 'معلومات تقديرية وقد لا تكون محدّثة — تأكد من السفارة قبل السفر.',
    visaChecking: 'جاري التحقق من متطلبات التأشيرة…',
    visaError: 'تعذر الاتصال بالخدمة الآن.',
    priceTitle: 'توقع الأسعار بالذكاء الاصطناعي',
    priceSub: 'توقع أسعار 30 يوماً مع نصيحة الحجز المثلى.',
    predict: 'توقع',
    priceAnalyzing: 'يحلل الذكاء الاصطناعي أنماط الأسعار…',
    priceErrorTemplate: 'أفضل توقيت للحجز: بعد {bestIdx} يوماً — وفر حتى {saving}%.',
    voiceTitle: 'الترجمة الصوتية الفورية',
    voiceSub: 'تحدث أو اكتب — يترجم الذكاء الاصطناعي فورياً.',
    speak: 'تحدث',
    translatePlaceholder: 'أو اكتب نصاً للترجمة…',
    translateBtn: 'ترجم',
    translationPlaceholder: 'ستظهر الترجمة هنا.',
    translating: 'جاري الترجمة…',
    translateError: 'تعذرت الترجمة الآن.',
    budgetTitle: 'مخطط الميزانية الذكي',
    budgetSub: 'أدخل ميزانيتك — يوزعها الذكاء الاصطناعي بذكاء.',
    budgetPlaceholder: 'ميزانيتك بالدولار',
    plan: 'خطط',
    enterBudgetPrompt: 'أدخل ميزانيتك لرؤية التوزيع',
    budgetAnalyzing: 'جاري التحليل…',
    budgetError: 'تعذر الاتصال بالخدمة الآن.',
    carbonTitle: 'تتبع البصمة الكربونية',
    carbonSub: 'احسب انبعاثات رحلتك وتعوّض عنها.',
    from: 'من',
    to: 'إلى',
    economy: 'اقتصادي ✈️',
    business: 'رجال أعمال 🎩',
    firstClass: 'درجة أولى 👑',
    calculate: 'احسب',
    kgCO2: 'كجم CO₂',
    trees: 'أشجار',
    offset: 'تعويض',
    enterTripPrompt: 'أدخل رحلتك لحساب البصمة الكربونية',
  },
  search: {
    overline: 'بحث',
    titlePlain: 'نتائج',
    titleEm: 'البحث',
    placeholder: 'ابحث عن أي شيء...',
    searchBtn: 'بحث',
    startTitle: 'ابدأ البحث',
    startSub: 'اكتب وجهة أو اسم فندق أو معلم سياحي بالأعلى.',
    resultsTemplate: '{count} نتيجة لـ "{query}"',
    noResultsTemplate: 'لا توجد نتائج لـ "{query}"',
    nothingFoundTitle: 'لا توجد نتائج',
    nothingFoundSub: 'جرّب كلمة بحث مختلفة.',
    foundTemplate: '{count} نتيجة',
    perNightUnit: '/ ليلة',
    entryUnit: 'دخول',
  },
  home: {
    badge: 'ذكاء اصطناعي حقيقي · حجوزات حقيقية · الدفع بعملة Pi',
    heroPart1: 'سافر', heroPart1Em: false,
    heroPart2: 'بذكاء.', heroPart2Em: true,
    heroPart3: 'عِش', heroPart3Em: false,
    heroPart4: 'بجرأة.', heroPart4Em: true,
    subtitle: 'تخطيط مدعوم بالذكاء الاصطناعي، أسعار لحظية، حجز متكامل من البداية للنهاية — كل ما تحتاجه في منصة واحدة عالمية.',
    statDestinations: 'وجهة',
    statHotels: 'فندق',
    statTravelers: 'مسافر',
    statLanguages: 'لغة',
    tabHotels: 'فنادق',
    tabFlights: 'رحلات',
    tabPackages: 'باقات',
    tabVisa: 'تأشيرة',
    soon: 'قريباً',
    destinationLabel: 'الوجهة',
    destinationPlaceholder: 'إلى أين تريد السفر؟',
    datesLabel: 'تواريخ',
    selectDates: 'اختر التواريخ',
    guestsLabel: 'ضيوف',
    guestsValue: '2 بالغين · غرفة',
    searchBtn: 'بحث بالذكاء الاصطناعي',
    flashDeals: 'عروض فلاش',
    exchangeRates: 'أسعار الصرف اللحظية',
    popularDestinations: 'الوجهات الأكثر شعبية',
    viewAll: 'عرض الكل ←',
    topHotels: 'أفضل الفنادق تقييماً',
    travelerReviews: 'آراء المسافرين',
    more: 'المزيد ←',
    aiFeatures: 'مميزات الذكاء الاصطناعي الحصرية',
    phase2Features: 'ميزات المرحلة الثانية',
    exclusiveToVa: 'حصرياً في Va Travel',
    priceDrop: 'انخفض السعر',
    freeCancel: 'إلغاء مجاني',
    instantConfirm: 'تأكيد فوري',
    bookNow: 'احجز →',
    fromPrefix: 'من ',
    perNight: '/ليلة',
    ticker: [
      '✈️ أرخص رحلة لطوكيو اليوم: <strong>$420</strong> من القاهرة',
      '🏨 <strong>برج العرب</strong> دبي: خصم 35% هذا الأسبوع',
      '🌡️ طقس المالديف الآن: <strong>29°C ☀️</strong>',
      '🛂 تأشيرة تركيا مجانية لـ <strong>90 دولة</strong>',
      '💰 بالي 7 أيام بـ <strong>$1,200</strong> — أفضل عرض الشهر',
      '🌍 <strong>Va Travel</strong> متاح الآن في 180+ دولة',
    ],
    categories: ['🔥 الأكثر طلباً', '🏖️ شواطئ', '🏔️ جبال', '🏙️ مدن', '🌿 طبيعة', '🎭 ثقافة', '🍽️ مأكولات'],
  },
  common: {
    bookNow: 'احجز الآن',
    viewAll: 'عرض الكل',
    perNight: '/ليلة',
    perPerson: 'للشخص',
    freeEntry: 'دخول مجاني',
    loading: 'جاري التحميل',
    notFound: 'غير موجود',
    search: 'بحث',
    filters: 'تصفية',
    apply: 'تطبيق',
    reset: 'إعادة تعيين',
    back: 'رجوع',
    share: 'مشاركة',
    save: 'حفظ',
    close: 'إغلاق',
    next: 'التالي',
    prev: 'السابق',
    reviews: 'التقييمات',
    writeReview: 'كتابة تقييم',
    featured: 'مميز',
    popular: 'شائع',
    comingSoon: 'قريباً',
  },
  pages: {
    about: { title: 'عن Va Travel', subtitle: 'قصتنا' },
    hotels: { title: 'ابحث عن فندقك المثالي', subtitle: 'استكشف', searchPlaceholder: 'ابحث عن فنادق، مدن...' },
    attractions: { title: 'معالم رائعة', subtitle: 'اكتشف', searchPlaceholder: 'ابحث عن معالم...' },
    restaurants: { title: 'اكتشف مطاعم رائعة', subtitle: 'المطاعم', searchPlaceholder: 'ابحث عن مطاعم، مطابخ...' },
    bookings: {
      title: 'حجوزاتي',
      empty: 'لا توجد حجوزات بعد',
      emptyDesc: 'ستظهر رحلاتك القادمة هنا.',
      overline: 'الحساب',
      titleEm: 'حجوزاتي',
      emptyHint: 'ابدأ باستكشاف الوجهات ثم قم بأول حجز لك.',
      exploreAttractions: 'المعالم',
      cancel: 'إلغاء',
      cancelling: 'جارٍ الإلغاء…',
      requestRefund: 'طلب استرداد',
      requesting: 'جارٍ الطلب…',
      refundConfirm: 'هل تريد طلب استرداد لهذا الحجز؟ يُعالج يدوياً وقد يستغرق بضعة أيام.',
      cancelError: 'لم يعد بالإمكان إلغاء هذا الحجز.',
      cancelFailed: 'تعذّر إلغاء الحجز.',
    },
    dashboard: {
      title: 'لوحة التحكم',
      greeting: 'مرحباً',
      overline: 'لوحة التحكم',
      welcomeTemplate: 'أهلاً، {name}',
      loading: 'جارٍ تحميل لوحة التحكم',
      statBookings: 'إجمالي الحجوزات',
      statReviews: 'التقييمات المكتوبة',
      statFavorites: 'الأماكن المحفوظة',
      recentBookings: 'أحدث الحجوزات',
      quickActions: 'إجراءات سريعة',
      findHotels: 'ابحث عن فنادق',
      myBookings: 'حجوزاتي',
      emptyTitle: 'لا توجد حجوزات بعد',
      emptyDesc: 'ابدأ الاستكشاف واحجز رحلتك الأولى.',
      testnetLink: 'اختبار A2U (الشبكة التجريبية)',
    },
    wallet: {
      title: 'محفظتي',
      connect: 'ربط محفظة Pi',
      connectDesc: 'اربط محفظة Pi للاطلاع على رصيدك وكسب مكافآت على كل حجز.',
      noBrowser: 'متصفح Pi مطلوب',
      overline: 'شبكة Pi',
      titleEm: 'محفظتي',
      piBrowserDesc: 'افتح Va Travel في متصفح Pi للوصول إلى محفظتك.',
      connecting: 'جارٍ الاتصال…',
      piUserLabel: 'مستخدم شبكة Pi',
      piAccount: 'حساب شبكة Pi',
      activePayment: 'دفعة نشطة',
      paymentHistory: 'سجل المدفوعات',
      noTransactions: 'لا توجد معاملات',
      noTransactionsDesc: 'ستظهر مدفوعات Pi هنا بعد أول حجز لك.',
    },
  },
  account: {
    signInTitle: 'سجّل دخولك للمتابعة',
    signInDesc: 'هذه الصفحة تعرض حسابك أنت: حجوزاتك والأماكن التي حفظتها. سجّل الدخول وستجد كل شيء هنا.',
    signInCta: 'تسجيل الدخول',
    loadErrorTitle: 'لم يتم تحميل هذه الصفحة',
    loadErrorDesc: 'فشل الطلب ولم يتغيّر شيء. جرّب مرة أخرى بعد قليل.',
    retry: 'إعادة المحاولة',
    unknown: '—',
    exploreHotels: 'استكشف الفنادق',
    statusConfirmed: 'مؤكد',
    statusPending: 'قيد الانتظار',
    statusApproved: 'تمت الموافقة',
    statusCompleted: 'مكتمل',
    statusCancelled: 'ملغي',
    statusFailed: 'فشل',
    statusRefundRequested: 'طلب استرداد',
    typeHotel: 'فندق',
    typeAttraction: 'معلم',
    typeRestaurant: 'مطعم',
  },
};

const fr: Translations = {
  nav: {
    hotels: 'Hôtels',
    attractions: 'Attractions',
    restaurants: 'Restaurants',
    cities: 'Villes',
    favorites: 'Favoris',
    profile: 'Profil',
    aiAssistant: 'Assistant IA',
    signIn: 'Connexion',
    signUp: 'S\'inscrire',
    dashboard: 'Tableau de bord',
    signOut: 'Déconnexion',
  },
  header: {
    subtitle: 'Plateforme de voyage mondiale',
    piNetwork: 'Réseau Pi',
    piConnected: 'Connecté',
    notifTitle: 'Notifications',
    notifMarkAllRead: 'Tout marquer comme lu',
    notifEmpty: 'Aucune nouvelle notification',
  },
  ticker: [
    '✈️ Vol Tokyo le moins cher aujourd\'hui : **420 $** depuis Le Caire',
    '🏨 **Burj Al Arab** Dubaï : 35% de réduction cette semaine',
    '🌡️ Météo aux Maldives : **29°C ☀️**',
    '🛂 Visa gratuit pour la Turquie pour **90 pays**',
    '💰 Bali 7 jours à partir de **1 200 $**',
    '🌍 **Va Travel** disponible dans 180+ pays',
  ],
  bottomNav: {
    home: 'Accueil',
    explore: 'Explorer',
    plan: 'Planifier',
    ai: 'IA',
    saved: 'Favoris',
    me: 'Moi',
  },
  hero: {
    tag: 'Propulsé par Pi · IA en premier · Mondial',
    heading1: 'Le Monde',
    heading2: 'Vous Attend',
    heading3: '',
    subheading: 'Découvrez des destinations extraordinaires. Réservez avec Pi. Des expériences sélectionnées par IA.',
    searchPlaceholder: {
      hotels: 'Rechercher des hôtels…',
      attractions: 'Rechercher des attractions…',
      restaurants: 'Rechercher des restaurants…',
      ai: 'Demandez à l\'IA…',
    },
    search: 'Rechercher',
    stats: {
      countries: 'Pays',
      properties: 'Propriétés',
      travelers: 'Voyageurs',
      payments: 'Paiements Pi',
    },
  },
  features: {
    sectionTag: 'Pourquoi Va Travel',
    sectionTitle1: 'Voyage',
    sectionTitle2: 'Réinventé',
    items: [
      { title: 'Voyage par IA', desc: 'Recommandations personnalisées par Claude AI, apprenant vos préférences.' },
      { title: 'Portée Mondiale', desc: '180+ pays, 50 000+ propriétés et des millions d\'expériences à portée de main.' },
      { title: 'Paiements Pi', desc: 'Réservez hôtels, circuits et restaurants avec Pi Network — l\'avenir des paiements.' },
      { title: 'Annonces Vérifiées', desc: 'Chaque propriété est examinée manuellement pour garantir les meilleurs standards.' },
      { title: 'Réservation Instantanée', desc: 'Disponibilité en temps réel et réservations confirmées en quelques secondes.' },
      { title: 'Support Concierge', desc: 'Assistance multilingue 24h/24 par des experts humains et l\'IA.' },
    ],
  },
  destinations: {
    sectionTag: 'Destinations Populaires',
    sectionTitle1: 'Où Allez-Vous',
    sectionTitle2: 'Partir ?',
    viewAll: 'Tout Voir',
  },
  howItWorks: {
    sectionTag: 'Comment ça Marche',
    sectionTitle1: 'Quatre Étapes vers',
    sectionTitle2: 'l\'Aventure',
    steps: [
      { num: '01', title: 'Créer un Compte', desc: 'Inscrivez-vous avec votre Pi Wallet en quelques secondes.' },
      { num: '02', title: 'Découvrir', desc: 'Parcourez les hôtels, restaurants et attractions sélectionnés par IA.' },
      { num: '03', title: 'Réserver avec Pi', desc: 'Payez facilement avec Pi Network — la crypto la plus accessible.' },
      { num: '04', title: 'Voyager & Gagner', desc: 'Profitez de votre voyage et gagnez des récompenses Pi.' },
    ],
    stats: {
      bookingTime: '< 60s',
      bookingTimeLabel: 'Temps de réservation moyen',
      hiddenFees: '0%',
      hiddenFeesLabel: 'Frais cachés',
      support: '24/7',
      supportLabel: 'Support disponible',
    },
  },
  piIntegration: {
    sectionTag: 'Intégration Pi Network',
    sectionTitle: 'Payez avec Pi',
    subheading: 'Va Travel est l\'une des premières plateformes de voyage de luxe intégrée nativement avec Pi Network.',
    pillars: [
      { title: 'Gagnez des Récompenses Pi', desc: 'Recevez des Pi pour chaque réservation, avis et parrainage.' },
      { title: 'Paiements Sécurisés', desc: 'La blockchain Pi garantit que chaque transaction est transparente.' },
      { title: 'Acceptation Mondiale', desc: 'Utilisez Pi dans des milliers de propriétés vérifiées dans le monde.' },
      { title: 'Écosystème Croissant', desc: 'Faites partie de la plus grande communauté crypto avec 47M+ utilisateurs.' },
    ],
    steps: [
      'Connectez votre Pi Wallet à votre compte Va Travel.',
      'Parcourez et sélectionnez parmi des milliers d\'annonces vérifiées.',
      'Confirmez votre réservation — payez instantanément avec Pi.',
      'Voyagez, gagnez des récompenses, et laissez des avis vérifiés.',
    ],
    connectBtn: 'Connecter Pi Wallet',
    stats: [
      { suffix: 'M+', label: 'Utilisateurs Pi' },
      { suffix: '+', label: 'Pays' },
      { suffix: '%', label: 'Frais de Transaction' },
      { suffix: '%', label: 'Sécurisé Blockchain' },
    ],
  },
  footer: {
    description: 'Plateforme de voyage mondiale propulsée par l\'IA sur Pi Network. Réservez, explorez et gagnez.',
    sections: { explore: 'Explorer', account: 'Compte', company: 'Entreprise', legal: 'Légal' },
    companyLinks: ['À propos', 'Blog', 'Carrières', 'Presse', 'Contact'],
    legalLinks: ['Confidentialité', 'Conditions', 'Cookies', 'Confiance et sécurité', "Centre d'aide"],
    newsletter: {
      tag: 'Actualités Voyages',
      desc: 'Obtenez des récompenses Pi exclusives et des actualités de destinations.',
      placeholder: 'votre@email.com',
      btn: 'S\'abonner',
    },
    copyright: 'Va Travel. Tous droits réservés.',
    poweredBy: 'Propulsé par π Pi Network',
    aiPowered: 'Propulsé par IA',
  },
  profile: {
    title: 'Profil',
    menuBookings: 'Mes Réservations',
    menuPayments: 'Paiements et Portefeuille',
    menuSettings: 'Paramètres',
    menuSaved: 'Lieux Enregistrés',
    guestName: 'Voyageur Invité',
    welcomeBack: 'Bon retour',
    signInPrompt: 'Connectez-vous pour débloquer toutes les fonctionnalités',
    signOut: 'Déconnexion',
    signInRegister: "Se connecter / S'inscrire",
    loyalty: 'Fidélité',
    goldMember: 'Membre Or',
    points: 'points',
    earnPoints: 'Réservez pour commencer à gagner des points',
  },
  favorites: {
    emptyTitle: 'Aucun lieu enregistré pour le moment',
    emptySub: "Appuyez sur ❤️ sur n'importe quelle destination sur la page d'accueil pour l'enregistrer ici",
    emptyBtn: 'Explorer les destinations',
    removeSaved: 'Retirer des favoris',
  },
  phase2: {
    packTitle: 'Liste de Bagages IA',
    packSub: "Indiquez votre destination à l'IA — obtenez une liste de bagages personnalisée.",
    packDestPlaceholder: 'Destination (ex. Bali)',
    days: 'jours',
    packGenerate: 'Générer la Liste',
    packGenerating: 'Génération de votre liste…',
    packReadyTemplate: '✓ Liste prête pour votre voyage de {days} jours à {dest}',
    packError: 'Impossible de générer la liste pour le moment. Réessayez.',
    packStyles: ['🏖️ Plage', '🏙️ Ville', '🏔️ Montagne', '💼 Affaires'],
    cmpTitle: 'Comparer les Destinations',
    cmpSub: 'Comparez deux destinations côte à côte.',
    cmpNow: 'Comparer Maintenant',
    cmpAnalyzing: 'Analyse des deux destinations…',
    cmpWinnerTemplate: '🏆 {winner} offre un meilleur rapport qualité-prix.',
    cmpCriteria: 'Critère',
    cmpPrice: '💰 Prix/nuit',
    cmpWeather: '🌡️ Météo',
    cmpFood: '🍽️ Cuisine',
    cmpBeaches: '🏖️ Plages',
    cmpCulture: '🏛️ Culture',
    cmpSafety: '🛡️ Sécurité',
    groupTitle: 'Planificateur de Voyage en Groupe',
    groupSub: 'Ajoutez des membres du groupe — répartissez les coûts équitablement.',
    memberName: 'Nom du membre',
    add: 'Ajouter',
    destination: 'Destination',
    totalBudget: 'Budget total $',
    planGroupTrip: 'Planifier le Voyage en Groupe',
    groupPlanning: 'Planification de votre voyage en groupe…',
    costSplitTemplate: '✓ Répartition des coûts : {amount}$/personne.',
    perPerson: 'Par personne',
    defaultMembers: ['Lucas', 'Emma'],
    calTitle: 'Calendrier de Prix Intelligent',
    calSub: 'Consultez les dates les moins chères sur le calendrier.',
    openCalendar: 'Ouvrir le Calendrier',
    cheap: 'Économique',
    mid: 'Moyen',
    high: 'Élevé',
    weekdayAbbrev: ['Di','Lu','Ma','Me','Je','Ve','Sa'],
    monthNames: ['Jan','Fév','Mar','Avr','Mai','Juin','Juil','Août','Sep','Oct','Nov','Déc'],
  },
  aiCards: {
    langName: 'French',
    moodTitle: 'Concierge IA Émotionnel',
    moodSub: "Dites-moi comment vous vous sentez — l'IA trouve votre destination idéale.",
    moodPlaceholder: 'Ou décrivez votre humeur librement…',
    discover: 'Découvrir',
    moodFinding: "L'IA recherche votre destination idéale…",
    moodError: 'Impossible de contacter le service. Réessayez.',
    visaTitle: 'Vérificateur de Visa Intelligent',
    visaSub: 'Connaissez instantanément les exigences de visa pour tout passeport et destination.',
    yourPassport: 'Votre passeport',
    destinationLabel: 'Destination',
    checkVisa: 'Vérifier le Visa',
    visaDisclaimer: "Estimation IA, peut ne pas être à jour — vérifiez auprès de l'ambassade avant de voyager.",
    visaChecking: 'Vérification des exigences de visa…',
    visaError: 'Impossible de contacter le service actuellement.',
    priceTitle: 'IA de Prévision des Prix',
    priceSub: 'Prévision des prix sur 30 jours avec conseil de réservation IA.',
    predict: 'Prédire',
    priceAnalyzing: "L'IA analyse les tendances de prix…",
    priceErrorTemplate: "Meilleure période de réservation : jour {bestIdx} — économisez jusqu'à {saving}%.",
    voiceTitle: 'Traduction Vocale IA',
    voiceSub: "Parlez ou tapez — l'IA traduit instantanément.",
    speak: 'Parler',
    translatePlaceholder: 'Ou tapez le texte à traduire…',
    translateBtn: 'Traduire',
    translationPlaceholder: 'La traduction apparaîtra ici.',
    translating: 'Traduction…',
    translateError: 'Traduction indisponible pour le moment.',
    budgetTitle: 'Planificateur de Budget IA',
    budgetSub: "Indiquez votre budget — l'IA le répartit intelligemment.",
    budgetPlaceholder: 'Votre budget en USD',
    plan: 'Planifier',
    enterBudgetPrompt: 'Indiquez votre budget pour voir la répartition',
    budgetAnalyzing: 'Analyse en cours…',
    budgetError: 'Impossible de contacter le service actuellement.',
    carbonTitle: 'Suivi de l\'Empreinte Carbone',
    carbonSub: 'Calculez les émissions de votre voyage et compensez-les.',
    from: 'De',
    to: 'À',
    economy: 'Économique ✈️',
    business: 'Affaires 🎩',
    firstClass: 'Première Classe 👑',
    calculate: 'Calculer',
    kgCO2: 'kg CO₂',
    trees: 'Arbres',
    offset: 'Compensation',
    enterTripPrompt: 'Indiquez votre voyage pour calculer son empreinte',
  },
  search: {
    overline: 'Recherche',
    titlePlain: 'Résultats de',
    titleEm: 'Recherche',
    placeholder: 'Rechercher n\'importe quoi...',
    searchBtn: 'Rechercher',
    startTitle: 'Commencez la Recherche',
    startSub: 'Tapez une destination, un nom d\'hôtel ou une attraction ci-dessus.',
    resultsTemplate: '{count} résultats pour « {query} »',
    noResultsTemplate: 'Aucun résultat pour « {query} »',
    nothingFoundTitle: 'Aucun Résultat',
    nothingFoundSub: 'Essayez un autre terme de recherche.',
    foundTemplate: '{count} trouvés',
    perNightUnit: '/ NUIT',
    entryUnit: 'ENTRÉE',
  },
  home: {
    badge: 'IA Réelle · Réservations Réelles · Paiement en Pi',
    heroPart1: 'Voyagez', heroPart1Em: true,
    heroPart2: 'Plus Malin.', heroPart2Em: false,
    heroPart3: 'Vivez', heroPart3Em: true,
    heroPart4: 'Plus Fort.', heroPart4Em: false,
    subtitle: 'Planification par IA, prix en temps réel, réservation fluide de bout en bout — la plateforme de voyage la plus complète au monde.',
    statDestinations: 'Destinations',
    statHotels: 'Hôtels',
    statTravelers: 'Voyageurs',
    statLanguages: 'Langues',
    tabHotels: 'Hôtels',
    tabFlights: 'Vols',
    tabPackages: 'Forfaits',
    tabVisa: 'Visa',
    soon: 'Bientôt',
    destinationLabel: 'Destination',
    destinationPlaceholder: 'Où allez-vous ?',
    datesLabel: 'Dates',
    selectDates: 'Choisir les dates',
    guestsLabel: 'Voyageurs',
    guestsValue: '2 Adultes · 1 Chambre',
    searchBtn: "Rechercher avec l'IA",
    flashDeals: 'Offres Flash',
    exchangeRates: 'Taux de Change en Direct',
    popularDestinations: 'Destinations Populaires',
    viewAll: 'Voir tout →',
    topHotels: 'Hôtels les Mieux Notés',
    travelerReviews: 'Avis des Voyageurs',
    more: 'Plus →',
    aiFeatures: 'Fonctionnalités IA Exclusives',
    phase2Features: 'Fonctionnalités Phase 2',
    exclusiveToVa: 'Exclusif à Va Travel',
    priceDrop: 'Baisse de Prix',
    freeCancel: 'Annulation gratuite',
    instantConfirm: 'Confirmation instantanée',
    bookNow: 'Réserver →',
    fromPrefix: 'À partir de ',
    perNight: '/nuit',
    ticker: [
      "✈️ Vol Tokyo le moins cher aujourd'hui : <strong>420 $</strong> depuis Le Caire",
      '🏨 <strong>Burj Al Arab</strong> Dubaï : 35% de réduction cette semaine',
      '🌡️ Maldives maintenant : <strong>29°C ☀️</strong> — moment idéal',
      "🛂 Visa gratuit pour la Turquie pour <strong>90 pays</strong> à l'arrivée",
      '💰 Meilleure offre : Bali 7 jours dès <strong>1 200 $</strong>',
      '🌍 <strong>Va Travel</strong> désormais disponible dans 180+ pays',
    ],
    categories: ['🔥 Tendance', '🏖️ Plages', '🏔️ Montagnes', '🏙️ Villes', '🌿 Nature', '🎭 Culture', '🍽️ Gastronomie'],
  },
  common: {
    bookNow: 'Réserver',
    viewAll: 'Tout Voir',
    perNight: '/nuit',
    perPerson: 'Par Personne',
    freeEntry: 'Entrée Gratuite',
    loading: 'Chargement',
    notFound: 'Non Trouvé',
    search: 'Rechercher',
    filters: 'Filtres',
    apply: 'Appliquer',
    reset: 'Réinitialiser',
    back: 'Retour',
    share: 'Partager',
    save: 'Sauvegarder',
    close: 'Fermer',
    next: 'Suivant',
    prev: 'Précédent',
    reviews: 'Avis',
    writeReview: 'Écrire un Avis',
    featured: 'En Vedette',
    popular: 'Populaire',
    comingSoon: 'Bientôt Disponible',
  },
  pages: {
    about: { title: 'À Propos de Va Travel', subtitle: 'Notre Histoire' },
    hotels: { title: 'Trouvez Votre Hôtel Idéal', subtitle: 'Explorer', searchPlaceholder: 'Rechercher hôtels, villes...' },
    attractions: { title: 'Attractions Incroyables', subtitle: 'Découvrir', searchPlaceholder: 'Rechercher attractions...' },
    restaurants: { title: 'Découvrez de Super Restaurants', subtitle: 'Gastronomie', searchPlaceholder: 'Rechercher restaurants, cuisines...' },
    bookings: {
      title: 'Mes Réservations',
      empty: 'Pas Encore de Réservations',
      emptyDesc: 'Vos prochains voyages apparaîtront ici.',
      overline: 'Compte',
      titleEm: 'Réservations',
      emptyHint: 'Commencez à explorer les destinations et faites votre première réservation.',
      exploreAttractions: 'Attractions',
      cancel: 'Annuler',
      cancelling: 'Annulation…',
      requestRefund: 'Demander un remboursement',
      requesting: 'Demande en cours…',
      refundConfirm: 'Demander le remboursement de cette réservation ? Traitement manuel, quelques jours peuvent être nécessaires.',
      cancelError: 'Cette réservation ne peut plus être annulée.',
      cancelFailed: 'Annulation impossible.',
    },
    dashboard: {
      title: 'Tableau de Bord',
      greeting: 'Bienvenue',
      overline: 'Tableau de bord',
      welcomeTemplate: 'Bienvenue, {name}',
      loading: 'Chargement du tableau de bord',
      statBookings: 'Réservations',
      statReviews: 'Avis rédigés',
      statFavorites: 'Lieux enregistrés',
      recentBookings: 'Réservations récentes',
      quickActions: 'Actions rapides',
      findHotels: 'Trouver des hôtels',
      myBookings: 'Mes réservations',
      emptyTitle: 'Aucune réservation',
      emptyDesc: 'Commencez à explorer et réservez votre premier voyage.',
      testnetLink: 'Test A2U (testnet)',
    },
    wallet: {
      title: 'Mon Portefeuille',
      connect: 'Connecter Pi Wallet',
      connectDesc: 'Connectez votre portefeuille Pi pour voir votre solde et gagner des récompenses.',
      noBrowser: 'Pi Browser Requis',
      overline: 'Pi Network',
      titleEm: 'Portefeuille',
      piBrowserDesc: 'Ouvrez Va Travel dans Pi Browser pour accéder à votre portefeuille.',
      connecting: 'Connexion…',
      piUserLabel: 'Utilisateur Pi Network',
      piAccount: 'Compte Pi Network',
      activePayment: 'Paiement actif',
      paymentHistory: 'Historique des paiements',
      noTransactions: 'Aucune transaction',
      noTransactionsDesc: 'Vos paiements Pi apparaîtront ici après votre première réservation.',
    },
  },
  account: {
    signInTitle: 'Connectez-vous pour continuer',
    signInDesc: 'Cette page affiche votre compte : vos réservations et les lieux enregistrés. Connectez-vous et tout sera là.',
    signInCta: 'Se connecter',
    loadErrorTitle: 'Chargement impossible',
    loadErrorDesc: 'La requête a échoué. Aucun changement effectué. Réessayez dans un instant.',
    retry: 'Réessayer',
    unknown: '—',
    exploreHotels: 'Explorer les hôtels',
    statusConfirmed: 'Confirmée',
    statusPending: 'En attente',
    statusApproved: 'Approuvé',
    statusCompleted: 'Terminé',
    statusCancelled: 'Annulée',
    statusFailed: 'Échoué',
    statusRefundRequested: 'Remboursement demandé',
    typeHotel: 'Hôtel',
    typeAttraction: 'Attraction',
    typeRestaurant: 'Restaurant',
  },
};

const es: Translations = {
  nav: {
    hotels: 'Hoteles',
    attractions: 'Atracciones',
    restaurants: 'Restaurantes',
    cities: 'Ciudades',
    favorites: 'Favoritos',
    profile: 'Perfil',
    aiAssistant: 'Asistente IA',
    signIn: 'Iniciar Sesión',
    signUp: 'Registrarse',
    dashboard: 'Panel',
    signOut: 'Cerrar Sesión',
  },
  header: {
    subtitle: 'Plataforma de viajes global',
    piNetwork: 'Red Pi',
    piConnected: 'Conectado',
    notifTitle: 'Notificaciones',
    notifMarkAllRead: 'Marcar todo como leído',
    notifEmpty: 'No hay notificaciones nuevas',
  },
  ticker: [
    '✈️ Vuelo más barato a Tokio hoy: **$420** desde El Cairo',
    '🏨 **Burj Al Arab** Dubái: 35% de descuento esta semana',
    '🌡️ Clima en Maldivas: **29°C ☀️**',
    '🛂 Visa gratis para Turquía en **90 países**',
    '💰 Bali 7 días desde **$1,200**',
    '🌍 **Va Travel** ya disponible en más de 180 países',
  ],
  bottomNav: {
    home: 'Inicio',
    explore: 'Explorar',
    plan: 'Planear',
    ai: 'IA',
    saved: 'Guardados',
    me: 'Yo',
  },
  hero: {
    tag: 'Impulsado por Pi · IA Primero · Global',
    heading1: 'El Mundo',
    heading2: 'Te Espera',
    heading3: '',
    subheading: 'Descubre destinos extraordinarios. Reserva con Pi. Experiencias curadas por IA para el viajero exigente.',
    searchPlaceholder: {
      hotels: 'Buscar hoteles…',
      attractions: 'Buscar atracciones…',
      restaurants: 'Buscar restaurantes…',
      ai: 'Pregunta a la IA…',
    },
    search: 'Buscar',
    stats: {
      countries: 'Países',
      properties: 'Propiedades',
      travelers: 'Viajeros',
      payments: 'Pagos Pi',
    },
  },
  features: {
    sectionTag: 'Por Qué Va Travel',
    sectionTitle1: 'Viaje',
    sectionTitle2: 'Reinventado',
    items: [
      { title: 'Viaje con IA', desc: 'Recomendaciones personalizadas por Claude AI, aprendiendo tus preferencias.' },
      { title: 'Alcance Global', desc: 'Más de 180 países, 50.000+ propiedades y millones de experiencias disponibles.' },
      { title: 'Pagos Pi', desc: 'Reserva hoteles, tours y restaurantes con Pi Network — el futuro de los pagos de viaje.' },
      { title: 'Listados Verificados', desc: 'Cada propiedad es revisada manualmente para garantizar los más altos estándares.' },
      { title: 'Reserva Instantánea', desc: 'Disponibilidad en tiempo real y reservas confirmadas en segundos.' },
      { title: 'Soporte Concierge', desc: 'Soporte multilingüe 24/7 de expertos humanos e IA.' },
    ],
  },
  destinations: {
    sectionTag: 'Destinos Populares',
    sectionTitle1: '¿A Dónde Vas',
    sectionTitle2: 'a Ir?',
    viewAll: 'Ver Todo',
  },
  howItWorks: {
    sectionTag: 'Cómo Funciona',
    sectionTitle1: 'Cuatro Pasos hacia',
    sectionTitle2: 'la Aventura',
    steps: [
      { num: '01', title: 'Crear Cuenta', desc: 'Regístrate con tu Pi Wallet en segundos. Sin tarjeta de crédito.' },
      { num: '02', title: 'Descubrir', desc: 'Explora hoteles, restaurantes y atracciones curados por IA en todo el mundo.' },
      { num: '03', title: 'Reservar con Pi', desc: 'Paga fácilmente con Pi Network — la cripto más accesible del mundo.' },
      { num: '04', title: 'Viajar y Ganar', desc: 'Disfruta tu viaje y gana recompensas Pi por cada reserva y reseña.' },
    ],
    stats: {
      bookingTime: '< 60s',
      bookingTimeLabel: 'Tiempo promedio de reserva',
      hiddenFees: '0%',
      hiddenFeesLabel: 'Tarifas ocultas',
      support: '24/7',
      supportLabel: 'Soporte disponible',
    },
  },
  piIntegration: {
    sectionTag: 'Integración Pi Network',
    sectionTitle: 'Paga con Pi',
    subheading: 'Va Travel es una de las primeras plataformas de viajes de lujo integrada nativamente con Pi Network.',
    pillars: [
      { title: 'Gana Recompensas Pi', desc: 'Recibe Pi por cada reserva, reseña y referido en la plataforma.' },
      { title: 'Pagos Seguros', desc: 'La blockchain de Pi garantiza que cada transacción sea transparente.' },
      { title: 'Aceptación Global', desc: 'Usa Pi en miles de propiedades y experiencias verificadas en todo el mundo.' },
      { title: 'Ecosistema en Crecimiento', desc: 'Sé parte de la comunidad cripto más grande con 47M+ usuarios activos.' },
    ],
    steps: [
      'Conecta tu Pi Wallet a tu cuenta de Va Travel.',
      'Explora y selecciona entre miles de listados verificados.',
      'Confirma tu reserva — paga instantáneamente con Pi.',
      'Viaja, gana recompensas y deja reseñas verificadas.',
    ],
    connectBtn: 'Conectar Pi Wallet',
    stats: [
      { suffix: 'M+', label: 'Usuarios Pi' },
      { suffix: '+', label: 'Países' },
      { suffix: '%', label: 'Tarifas de Transacción' },
      { suffix: '%', label: 'Seguridad Blockchain' },
    ],
  },
  footer: {
    description: 'Plataforma de viajes global con IA construida sobre Pi Network. Reserva, explora y gana.',
    sections: { explore: 'Explorar', account: 'Cuenta', company: 'Empresa', legal: 'Legal' },
    companyLinks: ['Sobre nosotros', 'Blog', 'Empleo', 'Prensa', 'Contacto'],
    legalLinks: ['Privacidad', 'Términos', 'Cookies', 'Confianza y seguridad', 'Centro de ayuda'],
    newsletter: {
      tag: 'Actualizaciones de Viaje',
      desc: 'Obtén recompensas Pi exclusivas y noticias de destinos.',
      placeholder: 'tu@email.com',
      btn: 'Suscribirse',
    },
    copyright: 'Va Travel. Todos los derechos reservados.',
    poweredBy: 'Impulsado por π Pi Network',
    aiPowered: 'Con IA',
  },
  profile: {
    title: 'Perfil',
    menuBookings: 'Mis Reservas',
    menuPayments: 'Pagos y Billetera',
    menuSettings: 'Configuración',
    menuSaved: 'Lugares Guardados',
    guestName: 'Viajero Invitado',
    welcomeBack: 'Bienvenido de nuevo',
    signInPrompt: 'Inicia sesión para desbloquear todas las funciones',
    signOut: 'Cerrar Sesión',
    signInRegister: 'Iniciar Sesión / Registrarse',
    loyalty: 'Fidelidad',
    goldMember: 'Miembro Oro',
    points: 'puntos',
    earnPoints: 'Reserva para empezar a ganar puntos',
  },
  favorites: {
    emptyTitle: 'Aún no hay lugares guardados',
    emptySub: 'Toca ❤️ en cualquier destino de la página principal para guardarlo aquí',
    emptyBtn: 'Explorar destinos',
    removeSaved: 'Quitar de guardados',
  },
  phase2: {
    packTitle: 'Lista de Equipaje con IA',
    packSub: 'Dile a la IA tu destino — obtén una lista de equipaje personalizada.',
    packDestPlaceholder: 'Destino (ej. Bali)',
    days: 'días',
    packGenerate: 'Generar Lista de Equipaje',
    packGenerating: 'Generando tu lista…',
    packReadyTemplate: '✓ Lista lista para tu viaje de {days} días a {dest}',
    packError: 'No se pudo generar la lista ahora. Inténtalo de nuevo.',
    packStyles: ['🏖️ Playa', '🏙️ Ciudad', '🏔️ Montaña', '💼 Negocios'],
    cmpTitle: 'Comparar Destinos',
    cmpSub: 'Compara dos destinos uno al lado del otro.',
    cmpNow: 'Comparar Ahora',
    cmpAnalyzing: 'Analizando ambos destinos…',
    cmpWinnerTemplate: '🏆 {winner} ofrece mejor relación calidad-precio.',
    cmpCriteria: 'Criterio',
    cmpPrice: '💰 Precio/noche',
    cmpWeather: '🌡️ Clima',
    cmpFood: '🍽️ Gastronomía',
    cmpBeaches: '🏖️ Playas',
    cmpCulture: '🏛️ Cultura',
// Complete translations for all supported locales

export type Locale = 'en' | 'ar' | 'fr' | 'es' | 'de' | 'zh' | 'ja' | 'ru';

export interface Translations {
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
  // Live ticker items shown under the header. Use **text** for the
  // highlighted (gold) segment, e.g. "Cheapest Tokyo flight today: **$420**".
  ticker: string[];
  // Bottom mobile navigation (6 tabs)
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
    aiFeatures: string;
    phase2Features: string;
    exclusiveToVa: string;
    priceDrop: string;
    freeCancel: string;
    instantConfirm: string;
    bookNow: string;
    fromPrefix: string;
    perNight: string;
    ticker: string[];
    categories: string[];
  };
  // Profile page
  profile: {
    title: string;
    menuBookings: string;
    menuPayments: string;
    menuSettings: string;
    menuSaved: string;
    guestName: string;
    welcomeBack: string;
    signInPrompt: string;
    signOut: string;
    signInRegister: string;
    loyalty: string;
    goldMember: string;
    points: string;
    earnPoints: string;
  };
  // Favorites page
  favorites: {
    emptyTitle: string;
    emptySub: string;
    emptyBtn: string;
    removeSaved: string;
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
    totalBudget: string;
    planGroupTrip: string;
    groupPlanning: string;
    costSplitTemplate: string;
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
  // AI Feature Cards (Mood Concierge, Visa Checker, Predictive Pricing, Voice Translation, Budget Planner, Carbon Tracker)
  aiCards: {
    langName: string;
    moodTitle: string;
    moodSub: string;
    moodPlaceholder: string;
    discover: string;
    moodFinding: string;
    moodError: string;
    visaTitle: string;
    visaSub: string;
    yourPassport: string;
    destinationLabel: string;
    checkVisa: string;
    visaDisclaimer: string;
    visaChecking: string;
    visaError: string;
    priceTitle: string;
    priceSub: string;
    predict: string;
    priceAnalyzing: string;
    priceErrorTemplate: string;
    voiceTitle: string;
    voiceSub: string;
    speak: string;
    translatePlaceholder: string;
    translateBtn: string;
    translationPlaceholder: string;
    translating: string;
    translateError: string;
    budgetTitle: string;
    budgetSub: string;
    budgetPlaceholder: string;
    plan: string;
    enterBudgetPrompt: string;
    budgetAnalyzing: string;
    budgetError: string;
    carbonTitle: string;
    carbonSub: string;
    from: string;
    to: string;
    economy: string;
    business: string;
    firstClass: string;
    calculate: string;
    kgCO2: string;
    trees: string;
    offset: string;
    enterTripPrompt: string;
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
}

const en: Translations = {
  nav: {
    hotels: 'Hotels',
    attractions: 'Attractions',
    restaurants: 'Restaurants',
    cities: 'Cities',
    favorites: 'Favorites',
    profile: 'Profile',
    aiAssistant: 'AI Assistant',
    signIn: 'Sign In',
    signUp: 'Sign Up',
    dashboard: 'Dashboard',
    signOut: 'Sign Out',
  },
  header: {
    subtitle: 'World-Class Travel Platform',
    piNetwork: 'Pi Network',
    piConnected: 'Connected',
    notifTitle: 'Notifications',
    notifMarkAllRead: 'Mark all as read',
    notifEmpty: 'No new notifications',
  },
  ticker: [
    '✈️ Cheapest Tokyo flight today: **$420** from Cairo',
    '🏨 **Burj Al Arab** Dubai: 35% off this week',
    '🌡️ Maldives now: **29°C ☀️** — perfect travel time',
    '🛂 Turkey visa-free for **90 countries** on arrival',
    '💰 Best deal: Bali 7 days from **$1,200**',
    '🌍 **Va Travel** now available in 180+ countries',
  ],
  bottomNav: {
    home: 'Home',
    explore: 'Explore',
    plan: 'Plan',
    ai: 'AI',
    saved: 'Saved',
    me: 'Me',
  },
  hero: {
    tag: 'Pi-Powered · AI-First · Global',
    heading1: 'The World',
    heading2: 'Awaits',
    heading3: 'You',
    subheading: 'Discover extraordinary destinations. Book with Pi. AI-curated experiences for the discerning traveller.',
    searchPlaceholder: {
      hotels: 'Search hotels…',
      attractions: 'Search attractions…',
      restaurants: 'Search restaurants…',
      ai: 'Ask AI anything…',
    },
    search: 'Search',
    stats: {
      countries: 'Countries',
      properties: 'Properties',
      travelers: 'Travelers',
      payments: 'Pi Payments',
    },
  },
  features: {
    sectionTag: 'Why Va Travel',
    sectionTitle1: 'Travel',
    sectionTitle2: 'Reimagined',
    items: [
      { title: 'AI-Curated Travel', desc: 'Personalised recommendations powered by Claude AI, learning your preferences for every journey.' },
      { title: 'Global Reach', desc: '180+ countries, 50,000+ properties, and millions of experiences available at your fingertips.' },
      { title: 'Pi Payments', desc: 'Seamlessly book hotels, tours, and dining using Pi Network — the future of travel payments.' },
      { title: 'Verified Listings', desc: 'Every property and attraction is manually reviewed to ensure the highest quality standards.' },
      { title: 'Instant Booking', desc: 'Real-time availability and confirmed reservations in seconds, no waiting required.' },
      { title: 'Concierge Support', desc: '24/7 multilingual support from human experts and AI to handle every travel request.' },
    ],
  },
  destinations: {
    sectionTag: 'Popular Destinations',
    sectionTitle1: 'Where Will You',
    sectionTitle2: 'Go?',
    viewAll: 'View All',
  },
  howItWorks: {
    sectionTag: 'How It Works',
    sectionTitle1: 'Four Steps to',
    sectionTitle2: 'Adventure',
    steps: [
      { num: '01', title: 'Create Account', desc: 'Sign up with your Pi Wallet in seconds. No credit card required.' },
      { num: '02', title: 'Discover', desc: 'Browse AI-curated hotels, restaurants, and attractions worldwide.' },
      { num: '03', title: 'Book with Pi', desc: "Pay seamlessly using Pi Network — the world's most accessible crypto." },
      { num: '04', title: 'Travel & Earn', desc: 'Enjoy your trip and earn Pi rewards for every booking and review.' },
    ],
    stats: {
      bookingTime: '< 60s',
      bookingTimeLabel: 'Average booking time',
      hiddenFees: '0%',
      hiddenFeesLabel: 'Hidden fees',
      support: '24/7',
      supportLabel: 'Support available',
    },
  },
  piIntegration: {
    sectionTag: 'Pi Network Integration',
    sectionTitle: 'Pay with Pi',
    subheading: 'Va Travel is one of the first luxury travel platforms natively integrated with Pi Network payments.',
    pillars: [
      { title: 'Earn Pi Rewards', desc: 'Receive Pi for every booking, review, and referral you make on the platform.' },
      { title: 'Secure Payments', desc: 'Pi Network blockchain ensures every transaction is transparent and tamper-proof.' },
      { title: 'Global Acceptance', desc: 'Use Pi at thousands of verified properties and experiences worldwide.' },
      { title: 'Growing Ecosystem', desc: "Be part of the world's largest crypto community with 47M+ active users." },
    ],
    steps: [
      'Connect your Pi Wallet to your Va Travel account.',
      'Browse and select from thousands of verified listings.',
      'Confirm your booking — pay instantly with Pi.',
      'Travel, earn rewards, and leave verified reviews.',
    ],
    connectBtn: 'Connect Pi Wallet',
    stats: [
      { suffix: 'M+', label: 'Pi Users' },
      { suffix: '+', label: 'Countries' },
      { suffix: '%', label: 'Transaction Fees' },
      { suffix: '%', label: 'Blockchain Secured' },
    ],
  },
  footer: {
    description: 'AI-powered global travel platform built on the Pi Network. Book, explore, and earn Pi rewards.',
    sections: { explore: 'Explore', account: 'Account', company: 'Company', legal: 'Legal' },
    companyLinks: ['About', 'Blog', 'Careers', 'Press', 'Contact'],
    legalLinks: ['Privacy', 'Terms', 'Cookies', 'Trust & Safety', 'Help Center'],
    newsletter: {
      tag: 'Travel Updates',
      desc: 'Get exclusive Pi rewards and destination news.',
      placeholder: 'your@email.com',
      btn: 'Subscribe',
    },
    copyright: 'Va Travel. All rights reserved.',
    poweredBy: 'Powered by π Pi Network',
    aiPowered: 'AI-Powered',
  },
  profile: {
    title: 'Profile',
    menuBookings: 'My Bookings',
    menuPayments: 'Payments & Wallet',
    menuSettings: 'Settings',
    menuSaved: 'Saved Places',
    guestName: 'Guest Traveler',
    welcomeBack: 'Welcome back',
    signInPrompt: 'Sign in to unlock all features',
    signOut: 'Sign Out',
    signInRegister: 'Sign In / Register',
    loyalty: 'Loyalty',
    goldMember: 'Gold Member',
    points: 'points',
    earnPoints: 'Book to start earning points',
  },
  favorites: {
    emptyTitle: 'No saved places yet',
    emptySub: 'Tap ❤️ on any destination on the home page to save it here',
    emptyBtn: 'Explore destinations',
    removeSaved: 'Remove from saved',
  },
  phase2: {
    packTitle: 'AI Packing List',
    packSub: 'Tell AI your destination — get a personalized packing list.',
    packDestPlaceholder: 'Destination (e.g. Bali)',
    days: 'days',
    packGenerate: 'Generate Packing List',
    packGenerating: 'Generating your list…',
    packReadyTemplate: '✓ List ready for your {days}-day trip to {dest}',
    packError: 'Could not generate the list right now. Please try again.',
    packStyles: ['🏖️ Beach', '🏙️ City', '🏔️ Mountain', '💼 Business'],
    cmpTitle: 'Destination Compare',
    cmpSub: 'Compare two destinations side by side.',
    cmpNow: 'Compare Now',
    cmpAnalyzing: 'Analyzing both destinations…',
    cmpWinnerTemplate: '🏆 {winner} offers better overall value based on price.',
    cmpCriteria: 'Criteria',
    cmpPrice: '💰 Price/night',
    cmpWeather: '🌡️ Weather',
    cmpFood: '🍽️ Food',
    cmpBeaches: '🏖️ Beaches',
    cmpCulture: '🏛️ Culture',
    cmpSafety: '🛡️ Safety',
    groupTitle: 'Group Trip Planner',
    groupSub: 'Add group members — split costs fairly.',
    memberName: 'Member name',
    add: 'Add',
    destination: 'Destination',
    totalBudget: 'Total budget $',
    planGroupTrip: 'Plan Group Trip',
    groupPlanning: 'Planning your group trip…',
    costSplitTemplate: '✓ Cost split: ${amount}/person.',
    perPerson: 'Per person',
    defaultMembers: ['Ahmed', 'Sarah'],
    calTitle: 'Smart Price Calendar',
    calSub: 'See the cheapest dates on the calendar.',
    openCalendar: 'Open Calendar',
    cheap: 'Cheap',
    mid: 'Mid',
    high: 'High',
    weekdayAbbrev: ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'],
    monthNames: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  },
  aiCards: {
    langName: 'English',
    moodTitle: 'Emotional AI Concierge',
    moodSub: 'Tell me how you feel — AI finds your perfect destination.',
    moodPlaceholder: 'Or describe your mood freely…',
    discover: 'Discover',
    moodFinding: 'Finding your perfect destination…',
    moodError: 'Could not reach the AI service. Please try again.',
    visaTitle: 'Smart Visa Checker',
    visaSub: 'Instantly know visa requirements for any passport & destination.',
    yourPassport: 'Your passport',
    destinationLabel: 'Destination',
    checkVisa: 'Check Visa',
    visaDisclaimer: 'AI estimate, may not be current — verify with the embassy before traveling.',
    visaChecking: 'Checking visa requirements…',
    visaError: 'Could not reach the AI service.',
    priceTitle: 'Predictive Pricing AI',
    priceSub: '30-day price forecast with AI-generated booking advice.',
    predict: 'Predict',
    priceAnalyzing: 'Analyzing price patterns…',
    priceErrorTemplate: 'Best booking window: day {bestIdx} — save up to {saving}%.',
    voiceTitle: 'Voice AI + Translation',
    voiceSub: 'Speak or type — AI translates instantly.',
    speak: 'Speak',
    translatePlaceholder: 'Or type text to translate…',
    translateBtn: 'Translate',
    translationPlaceholder: 'Translation will appear here.',
    translating: 'Translating…',
    translateError: 'Translation unavailable right now.',
    budgetTitle: 'AI Budget Planner',
    budgetSub: 'Enter your budget — AI allocates it smartly.',
    budgetPlaceholder: 'Your budget in USD',
    plan: 'Plan',
    enterBudgetPrompt: 'Enter your budget to see the breakdown',
    budgetAnalyzing: 'Analyzing…',
    budgetError: 'Could not reach the AI service.',
    carbonTitle: 'Carbon Footprint Tracker',
    carbonSub: "Calculate your trip's emissions and offset them.",
    from: 'From',
    to: 'To',
    economy: 'Economy ✈️',
    business: 'Business 🎩',
    firstClass: 'First Class 👑',
    calculate: 'Calculate',
    kgCO2: 'kg CO₂',
    trees: 'Trees',
    offset: 'Offset',
    enterTripPrompt: 'Enter your trip to calculate its footprint',
  },
  search: {
    overline: 'Search',
    titlePlain: 'Search',
    titleEm: 'Results',
    placeholder: 'Search everything...',
    searchBtn: 'Search',
    startTitle: 'Start Searching',
    startSub: 'Type a destination, hotel name, or attraction above.',
    resultsTemplate: '{count} results for "{query}"',
    noResultsTemplate: 'No results found for "{query}"',
    nothingFoundTitle: 'Nothing Found',
    nothingFoundSub: 'Try a different search term.',
    foundTemplate: '{count} found',
    perNightUnit: '/ NIGHT',
    entryUnit: 'ENTRY',
  },
  home: {
    badge: 'Real AI · Real Bookings · Pay with Pi',
    heroPart1: 'Travel', heroPart1Em: true,
    heroPart2: 'Smarter.', heroPart2Em: false,
    heroPart3: 'Live', heroPart3Em: true,
    heroPart4: 'Bolder.', heroPart4Em: false,
    subtitle: 'AI-powered planning, real-time prices, seamless end-to-end booking — the most complete travel platform in the world.',
    statDestinations: 'Destinations',
    statHotels: 'Hotels',
    statTravelers: 'Travelers',
    statLanguages: 'Languages',
    tabHotels: 'Hotels',
    tabFlights: 'Flights',
    tabPackages: 'Packages',
    tabVisa: 'Visa',
    soon: 'Soon',
    destinationLabel: 'Destination',
    destinationPlaceholder: 'Where to?',
    datesLabel: 'Dates',
    selectDates: 'Select dates',
    guestsLabel: 'Guests',
    guestsValue: '2 Adults · 1 Room',
    searchBtn: 'Search with AI',
    flashDeals: 'Flash Deals',
    exchangeRates: 'Live Exchange Rates',
    popularDestinations: 'Popular Destinations',
    viewAll: 'View all →',
    topHotels: 'Top Rated Hotels',
    travelerReviews: 'Traveler Reviews',
    more: 'More →',
    aiFeatures: 'Exclusive AI Features',
    phase2Features: 'Phase 2 Features',
    exclusiveToVa: 'Exclusive to Va Travel',
    priceDrop: 'Price Drop',
    freeCancel: 'Free cancel',
    instantConfirm: 'Instant confirm',
    bookNow: 'Book →',
    fromPrefix: 'From ',
    perNight: '/night',
    ticker: [
      '✈️ Cheapest Tokyo flight today: <strong>$420</strong> from Cairo',
      '🏨 <strong>Burj Al Arab</strong> Dubai: 35% off this week',
      '🌡️ Maldives now: <strong>29°C ☀️</strong> — perfect travel time',
      '🛂 Turkey visa-free for <strong>90 countries</strong> on arrival',
      '💰 Best deal: Bali 7 days from <strong>$1,200</strong>',
      '🌍 <strong>Va Travel</strong> now available in 180+ countries',
    ],
    categories: ['🔥 Trending', '🏖️ Beaches', '🏔️ Mountains', '🏙️ Cities', '🌿 Nature', '🎭 Culture', '🍽️ Culinary'],
  },
  common: {
    bookNow: 'Book Now',
    viewAll: 'View All',
    perNight: '/night',
    perPerson: 'Per Person',
    freeEntry: 'Free Entry',
    loading: 'Loading',
    notFound: 'Not Found',
    search: 'Search',
    filters: 'Filters',
    apply: 'Apply',
    reset: 'Reset',
    back: 'Back',
    share: 'Share',
    save: 'Save',
    close: 'Close',
    next: 'Next',
    prev: 'Prev',
    reviews: 'Reviews',
    writeReview: 'Write Review',
    featured: 'Featured',
    popular: 'Popular',
    comingSoon: 'Coming Soon',
  },
  pages: {
    about: { title: 'About Va Travel', subtitle: 'Our Story' },
    hotels: { title: 'Find Your Perfect Hotel', subtitle: 'Explore', searchPlaceholder: 'Search hotels, cities...' },
    attractions: { title: 'Amazing Attractions', subtitle: 'Discover', searchPlaceholder: 'Search attractions...' },
    restaurants: { title: 'Discover Great Restaurants', subtitle: 'Dining', searchPlaceholder: 'Search restaurants, cuisines...' },
    bookings: {
      title: 'My Bookings',
      empty: 'No Bookings Yet',
      emptyDesc: 'Your upcoming trips will appear here.',
      overline: 'Account',
      titleEm: 'Bookings',
      emptyHint: 'Start exploring destinations and make your first booking.',
      exploreAttractions: 'Attractions',
      cancel: 'Cancel',
      cancelling: 'Cancelling…',
      requestRefund: 'Request Refund',
      requesting: 'Requesting…',
      refundConfirm: 'Request a refund for this booking? This is processed manually and may take a few days.',
      cancelError: 'This booking can no longer be cancelled.',
      cancelFailed: 'Failed to cancel booking.',
    },
    dashboard: {
      title: 'Dashboard',
      greeting: 'Welcome',
      overline: 'Dashboard',
      welcomeTemplate: 'Welcome, {name}',
      loading: 'Loading Dashboard',
      statBookings: 'Total Bookings',
      statReviews: 'Reviews Written',
      statFavorites: 'Saved Places',
      recentBookings: 'Recent Bookings',
      quickActions: 'Quick Actions',
      findHotels: 'Find Hotels',
      myBookings: 'My Bookings',
      emptyTitle: 'No Bookings Yet',
      emptyDesc: 'Start exploring and book your first trip.',
      testnetLink: 'A2U Test (Testnet)',
    },
    wallet: {
      title: 'My Wallet',
      connect: 'Connect Pi Wallet',
      connectDesc: 'Sign in with Pi to see your payment history.',
      noBrowser: 'Pi Browser Required',
      overline: 'Pi Network',
      titleEm: 'Wallet',
      piBrowserDesc: 'Please open Va Travel in Pi Browser to access your wallet.',
      connecting: 'Connecting…',
      piUserLabel: 'Pi Network User',
      piAccount: 'Pi Network Account',
      activePayment: 'Active Payment',
      paymentHistory: 'Payment History',
      noTransactions: 'No Transactions',
      noTransactionsDesc: 'Your Pi payments will appear here after your first booking.',
    },
  },
  account: {
    signInTitle: 'Sign in to continue',
    signInDesc: 'This page shows your own account: your bookings and the places you saved. Sign in and everything will be here.',
    signInCta: 'Sign In',
    loadErrorTitle: 'This page did not load',
    loadErrorDesc: 'The request failed. Nothing was changed. Try again in a moment.',
    retry: 'Try Again',
    unknown: '—',
    exploreHotels: 'Explore Hotels',
    statusConfirmed: 'Confirmed',
    statusPending: 'Pending',
    statusApproved: 'Approved',
    statusCompleted: 'Completed',
    statusCancelled: 'Cancelled',
    statusFailed: 'Failed',
    statusRefundRequested: 'Refund Requested',
    typeHotel: 'Hotel',
    typeAttraction: 'Attraction',
    typeRestaurant: 'Restaurant',
  },
};

const ar: Translations = {
  nav: {
    hotels: 'الفنادق',
    attractions: 'المعالم',
    restaurants: 'المطاعم',
    cities: 'المدن',
    favorites: 'المفضلة',
    profile: 'الملف الشخصي',
    aiAssistant: 'مساعد الذكاء الاصطناعي',
    signIn: 'تسجيل الدخول',
    signUp: 'إنشاء حساب',
    dashboard: 'لوحة التحكم',
    signOut: 'تسجيل الخروج',
  },
  header: {
    subtitle: 'المنصة العالمية للسفر',
    piNetwork: 'شبكة Pi',
    piConnected: 'متصل',
    notifTitle: 'الإشعارات',
    notifMarkAllRead: 'تحديد الكل كمقروء',
    notifEmpty: 'لا توجد إشعارات جديدة',
  },
  ticker: [
    '✈️ أرخص رحلة لطوكيو اليوم: **$420** من القاهرة',
    '🏨 **فندق برج العرب** دبي: خصم 35% هذا الأسبوع',
    '🌡️ طقس المالديف الآن: **29°C ☀️**',
    '🛂 تأشيرة تركيا مجانية لـ **90 دولة**',
    '💰 بالي 7 أيام بـ **$1,200** — أفضل عرض الشهر',
    '🌍 **Va Travel** متاح الآن في 180+ دولة',
  ],
  bottomNav: {
    home: 'الرئيسية',
    explore: 'استكشف',
    plan: 'خطط',
    ai: 'AI',
    saved: 'محفوظ',
    me: 'أنا',
  },
  hero: {
    tag: 'مدعوم بـ Pi · الذكاء الاصطناعي أولاً · عالمي',
    heading1: 'العالم',
    heading2: 'ينتظرك',
    heading3: '',
    subheading: 'اكتشف وجهات استثنائية. احجز بـ Pi. تجارب مُختارة بالذكاء الاصطناعي للمسافر الراقي.',
    searchPlaceholder: {
      hotels: 'ابحث عن فنادق…',
      attractions: 'ابحث عن معالم…',
      restaurants: 'ابحث عن مطاعم…',
      ai: 'اسأل الذكاء الاصطناعي…',
    },
    search: 'بحث',
    stats: {
      countries: 'دولة',
      properties: 'عقار',
      travelers: 'مسافر',
      payments: 'مدفوعات Pi',
    },
  },
  features: {
    sectionTag: 'لماذا Va Travel',
    sectionTitle1: 'السفر',
    sectionTitle2: 'يُعاد تشكيله',
    items: [
      { title: 'سفر بالذكاء الاصطناعي', desc: 'توصيات مخصصة مدعومة بـ Claude AI، تتعلم تفضيلاتك في كل رحلة.' },
      { title: 'وصول عالمي', desc: 'أكثر من 180 دولة، 50,000+ عقار، وملايين التجارب في متناول يدك.' },
      { title: 'الدفع بـ Pi', desc: 'احجز الفنادق والجولات والمطاعم بسلاسة باستخدام شبكة Pi — مستقبل مدفوعات السفر.' },
      { title: 'قوائم موثّقة', desc: 'كل عقار ومعلم يُراجع يدوياً لضمان أعلى معايير الجودة.' },
      { title: 'حجز فوري', desc: 'توفر في الوقت الفعلي وحجوزات مؤكدة في ثوانٍ، دون انتظار.' },
      { title: 'دعم الكونسيرج', desc: 'دعم متعدد اللغات على مدار الساعة من خبراء بشريين وذكاء اصطناعي.' },
    ],
  },
  destinations: {
    sectionTag: 'الوجهات الشائعة',
    sectionTitle1: 'إلى أين ستذهب',
    sectionTitle2: 'اليوم؟',
    viewAll: 'عرض الكل',
  },
  howItWorks: {
    sectionTag: 'كيف يعمل',
    sectionTitle1: 'أربع خطوات نحو',
    sectionTitle2: 'المغامرة',
    steps: [
      { num: '٠١', title: 'أنشئ حسابك', desc: 'سجّل بمحفظة Pi في ثوانٍ. لا بطاقة ائتمانية مطلوبة.' },
      { num: '٠٢', title: 'اكتشف', desc: 'تصفّح فنادق ومطاعم ومعالم مُختارة بالذكاء الاصطناعي حول العالم.' },
      { num: '٠٣', title: 'احجز بـ Pi', desc: 'ادفع بسلاسة باستخدام شبكة Pi — العملة المشفرة الأكثر سهولة في العالم.' },
      { num: '٠٤', title: 'سافر واكسب', desc: 'استمتع برحلتك واكسب مكافآت Pi مقابل كل حجز وتقييم.' },
    ],
    stats: {
      bookingTime: '< 60ث',
      bookingTimeLabel: 'متوسط وقت الحجز',
      hiddenFees: '٠٪',
      hiddenFeesLabel: 'رسوم مخفية',
      support: '٢٤/٧',
      supportLabel: 'دعم متاح',
    },
  },
  piIntegration: {
    sectionTag: 'تكامل شبكة Pi',
    sectionTitle: 'ادفع بـ Pi',
    subheading: 'Va Travel واحدة من أولى منصات السفر الراقية المتكاملة أصلاً مع مدفوعات شبكة Pi.',
    pillars: [
      { title: 'اكسب مكافآت Pi', desc: 'احصل على Pi مقابل كل حجز وتقييم وإحالة على المنصة.' },
      { title: 'مدفوعات آمنة', desc: 'تضمن بلوكتشين Pi أن كل معاملة شفافة ومحمية من التلاعب.' },
      { title: 'قبول عالمي', desc: 'استخدم Pi في آلاف العقارات والتجارب الموثقة حول العالم.' },
      { title: 'نظام بيئي متنامٍ', desc: 'كن جزءاً من أكبر مجتمع عملات مشفرة في العالم بأكثر من 47 مليون مستخدم.' },
    ],
    steps: [
      'اربط محفظة Pi بحساب Va Travel الخاص بك.',
      'تصفّح واختر من بين آلاف القوائم الموثقة.',
      'أكّد حجزك — ادفع فوراً بـ Pi.',
      'سافر، اكسب المكافآت، واترك تقييمات موثقة.',
    ],
    connectBtn: 'ربط محفظة Pi',
    stats: [
      { suffix: 'م+', label: 'مستخدمي Pi' },
      { suffix: '+', label: 'دولة' },
      { suffix: '٪', label: 'رسوم المعاملات' },
      { suffix: '٪', label: 'مؤمَّن بالبلوكتشين' },
    ],
  },
  footer: {
    description: 'منصة سفر عالمية مدعومة بالذكاء الاصطناعي مبنية على شبكة Pi. احجز واستكشف واكسب مكافآت Pi.',
    sections: { explore: 'استكشف', account: 'الحساب', company: 'الشركة', legal: 'قانوني' },
    companyLinks: ['من نحن', 'المدونة', 'الوظائف', 'الصحافة', 'تواصل معنا'],
    legalLinks: ['الخصوصية', 'الشروط', 'ملفات تعريف الارتباط', 'الثقة والأمان', 'مركز المساعدة'],
    newsletter: {
      tag: 'تحديثات السفر',
      desc: 'احصل على مكافآت Pi حصرية وأخبار الوجهات.',
      placeholder: 'بريدك@example.com',
      btn: 'اشترك',
    },
    copyright: 'Va Travel. جميع الحقوق محفوظة.',
    poweredBy: 'مدعوم من π شبكة Pi',
    aiPowered: 'مدعوم بالذكاء الاصطناعي',
  },
  profile: {
    title: 'الملف الشخصي',
    menuBookings: 'حجوزاتي',
    menuPayments: 'وسائل الدفع والمحفظة',
    menuSettings: 'الإعدادات',
    menuSaved: 'الأماكن المحفوظة',
    guestName: 'مسافر ضيف',
    welcomeBack: 'مرحباً بعودتك',
    signInPrompt: 'سجّل دخولك لتفعيل كل المميزات',
    signOut: 'تسجيل الخروج',
    signInRegister: 'تسجيل الدخول / إنشاء حساب',
    loyalty: 'الولاء',
    goldMember: 'عضو ذهبي',
    points: 'نقطة',
    earnPoints: 'ابدأ الحجز لكسب النقاط',
  },
  favorites: {
    emptyTitle: 'لا توجد أماكن محفوظة بعد',
    emptySub: 'اضغط ❤️ على أي وجهة في الصفحة الرئيسية لحفظها هنا',
    emptyBtn: 'استكشف الوجهات',
    removeSaved: 'إزالة من المحفوظات',
  },
  phase2: {
    packTitle: 'مولّد قائمة الحقيبة',
    packSub: 'أخبر الذكاء الاصطناعي بوجهتك — يولّد قائمة حزم مخصصة.',
    packDestPlaceholder: 'الوجهة (مثال: بالي)',
    days: 'أيام',
    packGenerate: 'توليد قائمة الحقيبة',
    packGenerating: 'يولّد الذكاء الاصطناعي قائمتك…',
    packReadyTemplate: '✓ قائمة جاهزة لرحلة {days} أيام في {dest}',
    packError: 'تعذر توليد القائمة الآن. حاول مرة أخرى.',
    packStyles: ['🏖️ شاطئ', '🏙️ مدينة', '🏔️ جبال', '💼 أعمال'],
    cmpTitle: 'مقارنة الوجهات',
    cmpSub: 'قارن بين وجهتين جنباً إلى جنب.',
    cmpNow: 'قارن الآن',
    cmpAnalyzing: 'يحلل الذكاء الاصطناعي الوجهتين…',
    cmpWinnerTemplate: '🏆 {winner} أفضل قيمة بشكل عام بناءً على السعر.',
    cmpCriteria: 'المعيار',
    cmpPrice: '💰 السعر/ليلة',
    cmpWeather: '🌡️ الطقس',
    cmpFood: '🍽️ المطبخ',
    cmpBeaches: '🏖️ الشواطئ',
    cmpCulture: '🏛️ الثقافة',
    cmpSafety: '🛡️ الأمان',
    groupTitle: 'مخطط الرحلات الجماعية',
    groupSub: 'أضف أعضاء المجموعة — وزّع التكاليف بعدالة.',
    memberName: 'اسم العضو',
    add: 'إضافة',
    destination: 'الوجهة',
    totalBudget: 'إجمالي الميزانية $',
    planGroupTrip: 'خطط الرحلة الجماعية',
    groupPlanning: 'يخطط الذكاء الاصطناعي رحلتكم…',
    costSplitTemplate: '✓ تقسيم التكلفة: {amount}$ للشخص.',
    perPerson: 'لكل شخص',
    defaultMembers: ['أحمد', 'سارة'],
    calTitle: 'تقويم الأسعار الذكي',
    calSub: 'اعرف أرخص التواريخ في التقويم.',
    openCalendar: 'فتح التقويم',
    cheap: 'رخيص',
    mid: 'متوسط',
    high: 'مرتفع',
    weekdayAbbrev: ['أح', 'إث', 'ثل', 'أر', 'خم', 'جم', 'سب'],
    monthNames: ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'],
  },
  aiCards: {
    langName: 'Arabic',
    moodTitle: 'مستشار AI العاطفي',
    moodSub: 'أخبرني كيف تشعر — يجد لك الذكاء الاصطناعي وجهتك المثالية.',
    moodPlaceholder: 'أو صف مزاجك بحرية…',
    discover: 'اكتشف',
    moodFinding: 'يبحث الذكاء الاصطناعي عن وجهتك المثالية…',
    moodError: 'تعذر الاتصال بالخدمة الآن. حاول مرة أخرى.',
    visaTitle: 'فاحص التأشيرة الذكي',
    visaSub: 'اعرف متطلبات التأشيرة فورياً لأي جواز سفر ووجهة.',
    yourPassport: 'جواز سفرك',
    destinationLabel: 'الوجهة',
    checkVisa: 'فحص التأشيرة',
    visaDisclaimer: 'معلومات تقديرية وقد لا تكون محدّثة — تأكد من السفارة قبل السفر.',
    visaChecking: 'جاري التحقق من متطلبات التأشيرة…',
    visaError: 'تعذر الاتصال بالخدمة الآن.',
    priceTitle: 'توقع الأسعار بالذكاء الاصطناعي',
    priceSub: 'توقع أسعار 30 يوماً مع نصيحة الحجز المثلى.',
    predict: 'توقع',
    priceAnalyzing: 'يحلل الذكاء الاصطناعي أنماط الأسعار…',
    priceErrorTemplate: 'أفضل توقيت للحجز: بعد {bestIdx} يوماً — وفر حتى {saving}%.',
    voiceTitle: 'الترجمة الصوتية الفورية',
    voiceSub: 'تحدث أو اكتب — يترجم الذكاء الاصطناعي فورياً.',
    speak: 'تحدث',
    translatePlaceholder: 'أو اكتب نصاً للترجمة…',
    translateBtn: 'ترجم',
    translationPlaceholder: 'ستظهر الترجمة هنا.',
    translating: 'جاري الترجمة…',
    translateError: 'تعذرت الترجمة الآن.',
    budgetTitle: 'مخطط الميزانية الذكي',
    budgetSub: 'أدخل ميزانيتك — يوزعها الذكاء الاصطناعي بذكاء.',
    budgetPlaceholder: 'ميزانيتك بالدولار',
    plan: 'خطط',
    enterBudgetPrompt: 'أدخل ميزانيتك لرؤية التوزيع',
    budgetAnalyzing: 'جاري التحليل…',
    budgetError: 'تعذر الاتصال بالخدمة الآن.',
    carbonTitle: 'تتبع البصمة الكربونية',
    carbonSub: 'احسب انبعاثات رحلتك وتعوّض عنها.',
    from: 'من',
    to: 'إلى',
    economy: 'اقتصادي ✈️',
    business: 'رجال أعمال 🎩',
    firstClass: 'درجة أولى 👑',
    calculate: 'احسب',
    kgCO2: 'كجم CO₂',
    trees: 'أشجار',
    offset: 'تعويض',
    enterTripPrompt: 'أدخل رحلتك لحساب البصمة الكربونية',
  },
  search: {
    overline: 'بحث',
    titlePlain: 'نتائج',
    titleEm: 'البحث',
    placeholder: 'ابحث عن أي شيء...',
    searchBtn: 'بحث',
    startTitle: 'ابدأ البحث',
    startSub: 'اكتب وجهة أو اسم فندق أو معلم سياحي بالأعلى.',
    resultsTemplate: '{count} نتيجة لـ "{query}"',
    noResultsTemplate: 'لا توجد نتائج لـ "{query}"',
    nothingFoundTitle: 'لا توجد نتائج',
    nothingFoundSub: 'جرّب كلمة بحث مختلفة.',
    foundTemplate: '{count} نتيجة',
    perNightUnit: '/ ليلة',
    entryUnit: 'دخول',
  },
  home: {
    badge: 'ذكاء اصطناعي حقيقي · حجوزات حقيقية · الدفع بعملة Pi',
    heroPart1: 'سافر', heroPart1Em: false,
    heroPart2: 'بذكاء.', heroPart2Em: true,
    heroPart3: 'عِش', heroPart3Em: false,
    heroPart4: 'بجرأة.', heroPart4Em: true,
    subtitle: 'تخطيط مدعوم بالذكاء الاصطناعي، أسعار لحظية، حجز متكامل من البداية للنهاية — كل ما تحتاجه في منصة واحدة عالمية.',
    statDestinations: 'وجهة',
    statHotels: 'فندق',
    statTravelers: 'مسافر',
    statLanguages: 'لغة',
    tabHotels: 'فنادق',
    tabFlights: 'رحلات',
    tabPackages: 'باقات',
    tabVisa: 'تأشيرة',
    soon: 'قريباً',
    destinationLabel: 'الوجهة',
    destinationPlaceholder: 'إلى أين تريد السفر؟',
    datesLabel: 'تواريخ',
    selectDates: 'اختر التواريخ',
    guestsLabel: 'ضيوف',
    guestsValue: '2 بالغين · غرفة',
    searchBtn: 'بحث بالذكاء الاصطناعي',
    flashDeals: 'عروض فلاش',
    exchangeRates: 'أسعار الصرف اللحظية',
    popularDestinations: 'الوجهات الأكثر شعبية',
    viewAll: 'عرض الكل ←',
    topHotels: 'أفضل الفنادق تقييماً',
    travelerReviews: 'آراء المسافرين',
    more: 'المزيد ←',
    aiFeatures: 'مميزات الذكاء الاصطناعي الحصرية',
    phase2Features: 'ميزات المرحلة الثانية',
    exclusiveToVa: 'حصرياً في Va Travel',
    priceDrop: 'انخفض السعر',
    freeCancel: 'إلغاء مجاني',
    instantConfirm: 'تأكيد فوري',
    bookNow: 'احجز →',
    fromPrefix: 'من ',
    perNight: '/ليلة',
    ticker: [
      '✈️ أرخص رحلة لطوكيو اليوم: <strong>$420</strong> من القاهرة',
      '🏨 <strong>برج العرب</strong> دبي: خصم 35% هذا الأسبوع',
      '🌡️ طقس المالديف الآن: <strong>29°C ☀️</strong>',
      '🛂 تأشيرة تركيا مجانية لـ <strong>90 دولة</strong>',
      '💰 بالي 7 أيام بـ <strong>$1,200</strong> — أفضل عرض الشهر',
      '🌍 <strong>Va Travel</strong> متاح الآن في 180+ دولة',
    ],
    categories: ['🔥 الأكثر طلباً', '🏖️ شواطئ', '🏔️ جبال', '🏙️ مدن', '🌿 طبيعة', '🎭 ثقافة', '🍽️ مأكولات'],
  },
  common: {
    bookNow: 'احجز الآن',
    viewAll: 'عرض الكل',
    perNight: '/ليلة',
    perPerson: 'للشخص',
    freeEntry: 'دخول مجاني',
    loading: 'جاري التحميل',
    notFound: 'غير موجود',
    search: 'بحث',
    filters: 'تصفية',
    apply: 'تطبيق',
    reset: 'إعادة تعيين',
    back: 'رجوع',
    share: 'مشاركة',
    save: 'حفظ',
    close: 'إغلاق',
    next: 'التالي',
    prev: 'السابق',
    reviews: 'التقييمات',
    writeReview: 'كتابة تقييم',
    featured: 'مميز',
    popular: 'شائع',
    comingSoon: 'قريباً',
  },
  pages: {
    about: { title: 'عن Va Travel', subtitle: 'قصتنا' },
    hotels: { title: 'ابحث عن فندقك المثالي', subtitle: 'استكشف', searchPlaceholder: 'ابحث عن فنادق، مدن...' },
    attractions: { title: 'معالم رائعة', subtitle: 'اكتشف', searchPlaceholder: 'ابحث عن معالم...' },
    restaurants: { title: 'اكتشف مطاعم رائعة', subtitle: 'المطاعم', searchPlaceholder: 'ابحث عن مطاعم، مطابخ...' },
    bookings: {
      title: 'حجوزاتي',
      empty: 'لا توجد حجوزات بعد',
      emptyDesc: 'ستظهر رحلاتك القادمة هنا.',
      overline: 'الحساب',
      titleEm: 'حجوزاتي',
      emptyHint: 'ابدأ باستكشاف الوجهات ثم قم بأول حجز لك.',
      exploreAttractions: 'المعالم',
      cancel: 'إلغاء',
      cancelling: 'جارٍ الإلغاء…',
      requestRefund: 'طلب استرداد',
      requesting: 'جارٍ الطلب…',
      refundConfirm: 'هل تريد طلب استرداد لهذا الحجز؟ يُعالج يدوياً وقد يستغرق بضعة أيام.',
      cancelError: 'لم يعد بالإمكان إلغاء هذا الحجز.',
      cancelFailed: 'تعذّر إلغاء الحجز.',
    },
    dashboard: {
      title: 'لوحة التحكم',
      greeting: 'مرحباً',
      overline: 'لوحة التحكم',
      welcomeTemplate: 'أهلاً، {name}',
      loading: 'جارٍ تحميل لوحة التحكم',
      statBookings: 'إجمالي الحجوزات',
      statReviews: 'التقييمات المكتوبة',
      statFavorites: 'الأماكن المحفوظة',
      recentBookings: 'أحدث الحجوزات',
      quickActions: 'إجراءات سريعة',
      findHotels: 'ابحث عن فنادق',
      myBookings: 'حجوزاتي',
      emptyTitle: 'لا توجد حجوزات بعد',
      emptyDesc: 'ابدأ الاستكشاف واحجز رحلتك الأولى.',
      testnetLink: 'اختبار A2U (الشبكة التجريبية)',
    },
    wallet: {
      title: 'محفظتي',
      connect: 'ربط محفظة Pi',
      connectDesc: 'اربط محفظة Pi للاطلاع على رصيدك وكسب مكافآت على كل حجز.',
      noBrowser: 'متصفح Pi مطلوب',
      overline: 'شبكة Pi',
      titleEm: 'محفظتي',
      piBrowserDesc: 'افتح Va Travel في متصفح Pi للوصول إلى محفظتك.',
      connecting: 'جارٍ الاتصال…',
      piUserLabel: 'مستخدم شبكة Pi',
      piAccount: 'حساب شبكة Pi',
      activePayment: 'دفعة نشطة',
      paymentHistory: 'سجل المدفوعات',
      noTransactions: 'لا توجد معاملات',
      noTransactionsDesc: 'ستظهر مدفوعات Pi هنا بعد أول حجز لك.',
    },
  },
  account: {
    signInTitle: 'سجّل دخولك للمتابعة',
    signInDesc: 'هذه الصفحة تعرض حسابك أنت: حجوزاتك والأماكن التي حفظتها. سجّل الدخول وستجد كل شيء هنا.',
    signInCta: 'تسجيل الدخول',
    loadErrorTitle: 'لم يتم تحميل هذه الصفحة',
    loadErrorDesc: 'فشل الطلب ولم يتغيّر شيء. جرّب مرة أخرى بعد قليل.',
    retry: 'إعادة المحاولة',
    unknown: '—',
    exploreHotels: 'استكشف الفنادق',
    statusConfirmed: 'مؤكد',
    statusPending: 'قيد الانتظار',
    statusApproved: 'تمت الموافقة',
    statusCompleted: 'مكتمل',
    statusCancelled: 'ملغي',
    statusFailed: 'فشل',
    statusRefundRequested: 'طلب استرداد',
    typeHotel: 'فندق',
    typeAttraction: 'معلم',
    typeRestaurant: 'مطعم',
  },
};

const fr: Translations = {
  nav: {
    hotels: 'Hôtels',
    attractions: 'Attractions',
    restaurants: 'Restaurants',
    cities: 'Villes',
    favorites: 'Favoris',
    profile: 'Profil',
    aiAssistant: 'Assistant IA',
    signIn: 'Connexion',
    signUp: 'S\'inscrire',
    dashboard: 'Tableau de bord',
    signOut: 'Déconnexion',
  },
  header: {
    subtitle: 'Plateforme de voyage mondiale',
    piNetwork: 'Réseau Pi',
    piConnected: 'Connecté',
    notifTitle: 'Notifications',
    notifMarkAllRead: 'Tout marquer comme lu',
    notifEmpty: 'Aucune nouvelle notification',
  },
  ticker: [
    '✈️ Vol Tokyo le moins cher aujourd\'hui : **420 $** depuis Le Caire',
    '🏨 **Burj Al Arab** Dubaï : 35% de réduction cette semaine',
    '🌡️ Météo aux Maldives : **29°C ☀️**',
    '🛂 Visa gratuit pour la Turquie pour **90 pays**',
    '💰 Bali 7 jours à partir de **1 200 $**',
    '🌍 **Va Travel** disponible dans 180+ pays',
  ],
  bottomNav: {
    home: 'Accueil',
    explore: 'Explorer',
    plan: 'Planifier',
    ai: 'IA',
    saved: 'Favoris',
    me: 'Moi',
  },
  hero: {
    tag: 'Propulsé par Pi · IA en premier · Mondial',
    heading1: 'Le Monde',
    heading2: 'Vous Attend',
    heading3: '',
    subheading: 'Découvrez des destinations extraordinaires. Réservez avec Pi. Des expériences sélectionnées par IA.',
    searchPlaceholder: {
      hotels: 'Rechercher des hôtels…',
      attractions: 'Rechercher des attractions…',
      restaurants: 'Rechercher des restaurants…',
      ai: 'Demandez à l\'IA…',
    },
    search: 'Rechercher',
    stats: {
      countries: 'Pays',
      properties: 'Propriétés',
      travelers: 'Voyageurs',
      payments: 'Paiements Pi',
    },
  },
  features: {
    sectionTag: 'Pourquoi Va Travel',
    sectionTitle1: 'Voyage',
    sectionTitle2: 'Réinventé',
    items: [
      { title: 'Voyage par IA', desc: 'Recommandations personnalisées par Claude AI, apprenant vos préférences.' },
      { title: 'Portée Mondiale', desc: '180+ pays, 50 000+ propriétés et des millions d\'expériences à portée de main.' },
      { title: 'Paiements Pi', desc: 'Réservez hôtels, circuits et restaurants avec Pi Network — l\'avenir des paiements.' },
      { title: 'Annonces Vérifiées', desc: 'Chaque propriété est examinée manuellement pour garantir les meilleurs standards.' },
      { title: 'Réservation Instantanée', desc: 'Disponibilité en temps réel et réservations confirmées en quelques secondes.' },
      { title: 'Support Concierge', desc: 'Assistance multilingue 24h/24 par des experts humains et l\'IA.' },
    ],
  },
  destinations: {
    sectionTag: 'Destinations Populaires',
    sectionTitle1: 'Où Allez-Vous',
    sectionTitle2: 'Partir ?',
    viewAll: 'Tout Voir',
  },
  howItWorks: {
    sectionTag: 'Comment ça Marche',
    sectionTitle1: 'Quatre Étapes vers',
    sectionTitle2: 'l\'Aventure',
    steps: [
      { num: '01', title: 'Créer un Compte', desc: 'Inscrivez-vous avec votre Pi Wallet en quelques secondes.' },
      { num: '02', title: 'Découvrir', desc: 'Parcourez les hôtels, restaurants et attractions sélectionnés par IA.' },
      { num: '03', title: 'Réserver avec Pi', desc: 'Payez facilement avec Pi Network — la crypto la plus accessible.' },
      { num: '04', title: 'Voyager & Gagner', desc: 'Profitez de votre voyage et gagnez des récompenses Pi.' },
    ],
    stats: {
      bookingTime: '< 60s',
      bookingTimeLabel: 'Temps de réservation moyen',
      hiddenFees: '0%',
      hiddenFeesLabel: 'Frais cachés',
      support: '24/7',
      supportLabel: 'Support disponible',
    },
  },
  piIntegration: {
    sectionTag: 'Intégration Pi Network',
    sectionTitle: 'Payez avec Pi',
    subheading: 'Va Travel est l\'une des premières plateformes de voyage de luxe intégrée nativement avec Pi Network.',
    pillars: [
      { title: 'Gagnez des Récompenses Pi', desc: 'Recevez des Pi pour chaque réservation, avis et parrainage.' },
      { title: 'Paiements Sécurisés', desc: 'La blockchain Pi garantit que chaque transaction est transparente.' },
      { title: 'Acceptation Mondiale', desc: 'Utilisez Pi dans des milliers de propriétés vérifiées dans le monde.' },
      { title: 'Écosystème Croissant', desc: 'Faites partie de la plus grande communauté crypto avec 47M+ utilisateurs.' },
    ],
    steps: [
      'Connectez votre Pi Wallet à votre compte Va Travel.',
      'Parcourez et sélectionnez parmi des milliers d\'annonces vérifiées.',
      'Confirmez votre réservation — payez instantanément avec Pi.',
      'Voyagez, gagnez des récompenses, et laissez des avis vérifiés.',
    ],
    connectBtn: 'Connecter Pi Wallet',
    stats: [
      { suffix: 'M+', label: 'Utilisateurs Pi' },
      { suffix: '+', label: 'Pays' },
      { suffix: '%', label: 'Frais de Transaction' },
      { suffix: '%', label: 'Sécurisé Blockchain' },
    ],
  },
  footer: {
    description: 'Plateforme de voyage mondiale propulsée par l\'IA sur Pi Network. Réservez, explorez et gagnez.',
    sections: { explore: 'Explorer', account: 'Compte', company: 'Entreprise', legal: 'Légal' },
    companyLinks: ['À propos', 'Blog', 'Carrières', 'Presse', 'Contact'],
    legalLinks: ['Confidentialité', 'Conditions', 'Cookies', 'Confiance et sécurité', "Centre d'aide"],
    newsletter: {
      tag: 'Actualités Voyages',
      desc: 'Obtenez des récompenses Pi exclusives et des actualités de destinations.',
      placeholder: 'votre@email.com',
      btn: 'S\'abonner',
    },
    copyright: 'Va Travel. Tous droits réservés.',
    poweredBy: 'Propulsé par π Pi Network',
    aiPowered: 'Propulsé par IA',
  },
  profile: {
    title: 'Profil',
    menuBookings: 'Mes Réservations',
    menuPayments: 'Paiements et Portefeuille',
    menuSettings: 'Paramètres',
    menuSaved: 'Lieux Enregistrés',
    guestName: 'Voyageur Invité',
    welcomeBack: 'Bon retour',
    signInPrompt: 'Connectez-vous pour débloquer toutes les fonctionnalités',
    signOut: 'Déconnexion',
    signInRegister: "Se connecter / S'inscrire",
    loyalty: 'Fidélité',
    goldMember: 'Membre Or',
    points: 'points',
    earnPoints: 'Réservez pour commencer à gagner des points',
  },
  favorites: {
    emptyTitle: 'Aucun lieu enregistré pour le moment',
    emptySub: "Appuyez sur ❤️ sur n'importe quelle destination sur la page d'accueil pour l'enregistrer ici",
    emptyBtn: 'Explorer les destinations',
    removeSaved: 'Retirer des favoris',
  },
  phase2: {
    packTitle: 'Liste de Bagages IA',
    packSub: "Indiquez votre destination à l'IA — obtenez une liste de bagages personnalisée.",
    packDestPlaceholder: 'Destination (ex. Bali)',
    days: 'jours',
    packGenerate: 'Générer la Liste',
    packGenerating: 'Génération de votre liste…',
    packReadyTemplate: '✓ Liste prête pour votre voyage de {days} jours à {dest}',
    packError: 'Impossible de générer la liste pour le moment. Réessayez.',
    packStyles: ['🏖️ Plage', '🏙️ Ville', '🏔️ Montagne', '💼 Affaires'],
    cmpTitle: 'Comparer les Destinations',
    cmpSub: 'Comparez deux destinations côte à côte.',
    cmpNow: 'Comparer Maintenant',
    cmpAnalyzing: 'Analyse des deux destinations…',
    cmpWinnerTemplate: '🏆 {winner} offre un meilleur rapport qualité-prix.',
    cmpCriteria: 'Critère',
    cmpPrice: '💰 Prix/nuit',
    cmpWeather: '🌡️ Météo',
    cmpFood: '🍽️ Cuisine',
    cmpBeaches: '🏖️ Plages',
    cmpCulture: '🏛️ Culture',
    cmpSafety: '🛡️ Sécurité',
    groupTitle: 'Planificateur de Voyage en Groupe',
    groupSub: 'Ajoutez des membres du groupe — répartissez les coûts équitablement.',
    memberName: 'Nom du membre',
    add: 'Ajouter',
    destination: 'Destination',
    totalBudget: 'Budget total $',
    planGroupTrip: 'Planifier le Voyage en Groupe',
    groupPlanning: 'Planification de votre voyage en groupe…',
    costSplitTemplate: '✓ Répartition des coûts : {amount}$/personne.',
    perPerson: 'Par personne',
    defaultMembers: ['Lucas', 'Emma'],
    calTitle: 'Calendrier de Prix Intelligent',
    calSub: 'Consultez les dates les moins chères sur le calendrier.',
    openCalendar: 'Ouvrir le Calendrier',
    cheap: 'Économique',
    mid: 'Moyen',
    high: 'Élevé',
    weekdayAbbrev: ['Di','Lu','Ma','Me','Je','Ve','Sa'],
    monthNames: ['Jan','Fév','Mar','Avr','Mai','Juin','Juil','Août','Sep','Oct','Nov','Déc'],
  },
  aiCards: {
    langName: 'French',
    moodTitle: 'Concierge IA Émotionnel',
    moodSub: "Dites-moi comment vous vous sentez — l'IA trouve votre destination idéale.",
    moodPlaceholder: 'Ou décrivez votre humeur librement…',
    discover: 'Découvrir',
    moodFinding: "L'IA recherche votre destination idéale…",
    moodError: 'Impossible de contacter le service. Réessayez.',
    visaTitle: 'Vérificateur de Visa Intelligent',
    visaSub: 'Connaissez instantanément les exigences de visa pour tout passeport et destination.',
    yourPassport: 'Votre passeport',
    destinationLabel: 'Destination',
    checkVisa: 'Vérifier le Visa',
    visaDisclaimer: "Estimation IA, peut ne pas être à jour — vérifiez auprès de l'ambassade avant de voyager.",
    visaChecking: 'Vérification des exigences de visa…',
    visaError: 'Impossible de contacter le service actuellement.',
    priceTitle: 'IA de Prévision des Prix',
    priceSub: 'Prévision des prix sur 30 jours avec conseil de réservation IA.',
    predict: 'Prédire',
    priceAnalyzing: "L'IA analyse les tendances de prix…",
    priceErrorTemplate: "Meilleure période de réservation : jour {bestIdx} — économisez jusqu'à {saving}%.",
    voiceTitle: 'Traduction Vocale IA',
    voiceSub: "Parlez ou tapez — l'IA traduit instantanément.",
    speak: 'Parler',
    translatePlaceholder: 'Ou tapez le texte à traduire…',
    translateBtn: 'Traduire',
    translationPlaceholder: 'La traduction apparaîtra ici.',
    translating: 'Traduction…',
    translateError: 'Traduction indisponible pour le moment.',
    budgetTitle: 'Planificateur de Budget IA',
    budgetSub: "Indiquez votre budget — l'IA le répartit intelligemment.",
    budgetPlaceholder: 'Votre budget en USD',
    plan: 'Planifier',
    enterBudgetPrompt: 'Indiquez votre budget pour voir la répartition',
    budgetAnalyzing: 'Analyse en cours…',
    budgetError: 'Impossible de contacter le service actuellement.',
    carbonTitle: 'Suivi de l\'Empreinte Carbone',
    carbonSub: 'Calculez les émissions de votre voyage et compensez-les.',
    from: 'De',
    to: 'À',
    economy: 'Économique ✈️',
    business: 'Affaires 🎩',
    firstClass: 'Première Classe 👑',
    calculate: 'Calculer',
    kgCO2: 'kg CO₂',
    trees: 'Arbres',
    offset: 'Compensation',
    enterTripPrompt: 'Indiquez votre voyage pour calculer son empreinte',
  },
  search: {
    overline: 'Recherche',
    titlePlain: 'Résultats de',
    titleEm: 'Recherche',
    placeholder: 'Rechercher n\'importe quoi...',
    searchBtn: 'Rechercher',
    startTitle: 'Commencez la Recherche',
    startSub: 'Tapez une destination, un nom d\'hôtel ou une attraction ci-dessus.',
    resultsTemplate: '{count} résultats pour « {query} »',
    noResultsTemplate: 'Aucun résultat pour « {query} »',
    nothingFoundTitle: 'Aucun Résultat',
    nothingFoundSub: 'Essayez un autre terme de recherche.',
    foundTemplate: '{count} trouvés',
    perNightUnit: '/ NUIT',
    entryUnit: 'ENTRÉE',
  },
  home: {
    badge: 'IA Réelle · Réservations Réelles · Paiement en Pi',
    heroPart1: 'Voyagez', heroPart1Em: true,
    heroPart2: 'Plus Malin.', heroPart2Em: false,
    heroPart3: 'Vivez', heroPart3Em: true,
    heroPart4: 'Plus Fort.', heroPart4Em: false,
    subtitle: 'Planification par IA, prix en temps réel, réservation fluide de bout en bout — la plateforme de voyage la plus complète au monde.',
    statDestinations: 'Destinations',
    statHotels: 'Hôtels',
    statTravelers: 'Voyageurs',
    statLanguages: 'Langues',
    tabHotels: 'Hôtels',
    tabFlights: 'Vols',
    tabPackages: 'Forfaits',
    tabVisa: 'Visa',
    soon: 'Bientôt',
    destinationLabel: 'Destination',
    destinationPlaceholder: 'Où allez-vous ?',
    datesLabel: 'Dates',
    selectDates: 'Choisir les dates',
    guestsLabel: 'Voyageurs',
    guestsValue: '2 Adultes · 1 Chambre',
    searchBtn: "Rechercher avec l'IA",
    flashDeals: 'Offres Flash',
    exchangeRates: 'Taux de Change en Direct',
    popularDestinations: 'Destinations Populaires',
    viewAll: 'Voir tout →',
    topHotels: 'Hôtels les Mieux Notés',
    travelerReviews: 'Avis des Voyageurs',
    more: 'Plus →',
    aiFeatures: 'Fonctionnalités IA Exclusives',
    phase2Features: 'Fonctionnalités Phase 2',
    exclusiveToVa: 'Exclusif à Va Travel',
    priceDrop: 'Baisse de Prix',
    freeCancel: 'Annulation gratuite',
    instantConfirm: 'Confirmation instantanée',
    bookNow: 'Réserver →',
    fromPrefix: 'À partir de ',
    perNight: '/nuit',
    ticker: [
      "✈️ Vol Tokyo le moins cher aujourd'hui : <strong>420 $</strong> depuis Le Caire",
      '🏨 <strong>Burj Al Arab</strong> Dubaï : 35% de réduction cette semaine',
      '🌡️ Maldives maintenant : <strong>29°C ☀️</strong> — moment idéal',
      "🛂 Visa gratuit pour la Turquie pour <strong>90 pays</strong> à l'arrivée",
      '💰 Meilleure offre : Bali 7 jours dès <strong>1 200 $</strong>',
      '🌍 <strong>Va Travel</strong> désormais disponible dans 180+ pays',
    ],
    categories: ['🔥 Tendance', '🏖️ Plages', '🏔️ Montagnes', '🏙️ Villes', '🌿 Nature', '🎭 Culture', '🍽️ Gastronomie'],
  },
  common: {
    bookNow: 'Réserver',
    viewAll: 'Tout Voir',
    perNight: '/nuit',
    perPerson: 'Par Personne',
    freeEntry: 'Entrée Gratuite',
    loading: 'Chargement',
    notFound: 'Non Trouvé',
    search: 'Rechercher',
    filters: 'Filtres',
    apply: 'Appliquer',
    reset: 'Réinitialiser',
    back: 'Retour',
    share: 'Partager',
    save: 'Sauvegarder',
    close: 'Fermer',
    next: 'Suivant',
    prev: 'Précédent',
    reviews: 'Avis',
    writeReview: 'Écrire un Avis',
    featured: 'En Vedette',
    popular: 'Populaire',
    comingSoon: 'Bientôt Disponible',
  },
  pages: {
    about: { title: 'À Propos de Va Travel', subtitle: 'Notre Histoire' },
    hotels: { title: 'Trouvez Votre Hôtel Idéal', subtitle: 'Explorer', searchPlaceholder: 'Rechercher hôtels, villes...' },
    attractions: { title: 'Attractions Incroyables', subtitle: 'Découvrir', searchPlaceholder: 'Rechercher attractions...' },
    restaurants: { title: 'Découvrez de Super Restaurants', subtitle: 'Gastronomie', searchPlaceholder: 'Rechercher restaurants, cuisines...' },
    bookings: {
      title: 'Mes Réservations',
      empty: 'Pas Encore de Réservations',
      emptyDesc: 'Vos prochains voyages apparaîtront ici.',
      overline: 'Compte',
      titleEm: 'Réservations',
      emptyHint: 'Commencez à explorer les destinations et faites votre première réservation.',
      exploreAttractions: 'Attractions',
      cancel: 'Annuler',
      cancelling: 'Annulation…',
      requestRefund: 'Demander un remboursement',
      requesting: 'Demande en cours…',
      refundConfirm: 'Demander le remboursement de cette réservation ? Traitement manuel, quelques jours peuvent être nécessaires.',
      cancelError: 'Cette réservation ne peut plus être annulée.',
      cancelFailed: 'Annulation impossible.',
    },
    dashboard: {
      title: 'Tableau de Bord',
      greeting: 'Bienvenue',
      overline: 'Tableau de bord',
      welcomeTemplate: 'Bienvenue, {name}',
      loading: 'Chargement du tableau de bord',
      statBookings: 'Réservations',
      statReviews: 'Avis rédigés',
      statFavorites: 'Lieux enregistrés',
      recentBookings: 'Réservations récentes',
      quickActions: 'Actions rapides',
      findHotels: 'Trouver des hôtels',
      myBookings: 'Mes réservations',
      emptyTitle: 'Aucune réservation',
      emptyDesc: 'Commencez à explorer et réservez votre premier voyage.',
      testnetLink: 'Test A2U (testnet)',
    },
    wallet: {
      title: 'Mon Portefeuille',
      connect: 'Connecter Pi Wallet',
      connectDesc: 'Connectez votre portefeuille Pi pour voir votre solde et gagner des récompenses.',
      noBrowser: 'Pi Browser Requis',
      overline: 'Pi Network',
      titleEm: 'Portefeuille',
      piBrowserDesc: 'Ouvrez Va Travel dans Pi Browser pour accéder à votre portefeuille.',
      connecting: 'Connexion…',
      piUserLabel: 'Utilisateur Pi Network',
      piAccount: 'Compte Pi Network',
      activePayment: 'Paiement actif',
      paymentHistory: 'Historique des paiements',
      noTransactions: 'Aucune transaction',
      noTransactionsDesc: 'Vos paiements Pi apparaîtront ici après votre première réservation.',
    },
  },
  account: {
    signInTitle: 'Connectez-vous pour continuer',
    signInDesc: 'Cette page affiche votre compte : vos réservations et les lieux enregistrés. Connectez-vous et tout sera là.',
    signInCta: 'Se connecter',
    loadErrorTitle: 'Chargement impossible',
    loadErrorDesc: 'La requête a échoué. Aucun changement effectué. Réessayez dans un instant.',
    retry: 'Réessayer',
    unknown: '—',
    exploreHotels: 'Explorer les hôtels',
    statusConfirmed: 'Confirmée',
    statusPending: 'En attente',
    statusApproved: 'Approuvé',
    statusCompleted: 'Terminé',
    statusCancelled: 'Annulée',
    statusFailed: 'Échoué',
    statusRefundRequested: 'Remboursement demandé',
    typeHotel: 'Hôtel',
    typeAttraction: 'Attraction',
    typeRestaurant: 'Restaurant',
  },
};

const es: Translations = {
  nav: {
    hotels: 'Hoteles',
    attractions: 'Atracciones',
    restaurants: 'Restaurantes',
    cities: 'Ciudades',
    favorites: 'Favoritos',
    profile: 'Perfil',
    aiAssistant: 'Asistente IA',
    signIn: 'Iniciar Sesión',
    signUp: 'Registrarse',
    dashboard: 'Panel',
    signOut: 'Cerrar Sesión',
  },
  header: {
    subtitle: 'Plataforma de viajes global',
    piNetwork: 'Red Pi',
    piConnected: 'Conectado',
    notifTitle: 'Notificaciones',
    notifMarkAllRead: 'Marcar todo como leído',
    notifEmpty: 'No hay notificaciones nuevas',
  },
  ticker: [
    '✈️ Vuelo más barato a Tokio hoy: **$420** desde El Cairo',
    '🏨 **Burj Al Arab** Dubái: 35% de descuento esta semana',
    '🌡️ Clima en Maldivas: **29°C ☀️**',
    '🛂 Visa gratis para Turquía en **90 países**',
    '💰 Bali 7 días desde **$1,200**',
    '🌍 **Va Travel** ya disponible en más de 180 países',
  ],
  bottomNav: {
    home: 'Inicio',
    explore: 'Explorar',
    plan: 'Planear',
    ai: 'IA',
    saved: 'Guardados',
    me: 'Yo',
  },
  hero: {
    tag: 'Impulsado por Pi · IA Primero · Global',
    heading1: 'El Mundo',
    heading2: 'Te Espera',
    heading3: '',
    subheading: 'Descubre destinos extraordinarios. Reserva con Pi. Experiencias curadas por IA para el viajero exigente.',
    searchPlaceholder: {
      hotels: 'Buscar hoteles…',
      attractions: 'Buscar atracciones…',
      restaurants: 'Buscar restaurantes…',
      ai: 'Pregunta a la IA…',
    },
    search: 'Buscar',
    stats: {
      countries: 'Países',
      properties: 'Propiedades',
      travelers: 'Viajeros',
      payments: 'Pagos Pi',
    },
  },
  features: {
    sectionTag: 'Por Qué Va Travel',
    sectionTitle1: 'Viaje',
    sectionTitle2: 'Reinventado',
    items: [
      { title: 'Viaje con IA', desc: 'Recomendaciones personalizadas por Claude AI, aprendiendo tus preferencias.' },
      { title: 'Alcance Global', desc: 'Más de 180 países, 50.000+ propiedades y millones de experiencias disponibles.' },
      { title: 'Pagos Pi', desc: 'Reserva hoteles, tours y restaurantes con Pi Network — el futuro de los pagos de viaje.' },
      { title: 'Listados Verificados', desc: 'Cada propiedad es revisada manualmente para garantizar los más altos estándares.' },
      { title: 'Reserva Instantánea', desc: 'Disponibilidad en tiempo real y reservas confirmadas en segundos.' },
      { title: 'Soporte Concierge', desc: 'Soporte multilingüe 24/7 de expertos humanos e IA.' },
    ],
  },
  destinations: {
    sectionTag: 'Destinos Populares',
    sectionTitle1: '¿A Dónde Vas',
    sectionTitle2: 'a Ir?',
    viewAll: 'Ver Todo',
  },
  howItWorks: {
    sectionTag: 'Cómo Funciona',
    sectionTitle1: 'Cuatro Pasos hacia',
    sectionTitle2: 'la Aventura',
    steps: [
      { num: '01', title: 'Crear Cuenta', desc: 'Regístrate con tu Pi Wallet en segundos. Sin tarjeta de crédito.' },
      { num: '02', title: 'Descubrir', desc: 'Explora hoteles, restaurantes y atracciones curados por IA en todo el mundo.' },
      { num: '03', title: 'Reservar con Pi', desc: 'Paga fácilmente con Pi Network — la cripto más accesible del mundo.' },
      { num: '04', title: 'Viajar y Ganar', desc: 'Disfruta tu viaje y gana recompensas Pi por cada reserva y reseña.' },
    ],
    stats: {
      bookingTime: '< 60s',
      bookingTimeLabel: 'Tiempo promedio de reserva',
      hiddenFees: '0%',
      hiddenFeesLabel: 'Tarifas ocultas',
      support: '24/7',
      supportLabel: 'Soporte disponible',
    },
  },
  piIntegration: {
    sectionTag: 'Integración Pi Network',
    sectionTitle: 'Paga con Pi',
    subheading: 'Va Travel es una de las primeras plataformas de viajes de lujo integrada nativamente con Pi Network.',
    pillars: [
      { title: 'Gana Recompensas Pi', desc: 'Recibe Pi por cada reserva, reseña y referido en la plataforma.' },
      { title: 'Pagos Seguros', desc: 'La blockchain de Pi garantiza que cada transacción sea transparente.' },
      { title: 'Aceptación Global', desc: 'Usa Pi en miles de propiedades y experiencias verificadas en todo el mundo.' },
      { title: 'Ecosistema en Crecimiento', desc: 'Sé parte de la comunidad cripto más grande con 47M+ usuarios activos.' },
    ],
    steps: [
      'Conecta tu Pi Wallet a tu cuenta de Va Travel.',
      'Explora y selecciona entre miles de listados verificados.',
      'Confirma tu reserva — paga instantáneamente con Pi.',
      'Viaja, gana recompensas y deja reseñas verificadas.',
    ],
    connectBtn: 'Conectar Pi Wallet',
    stats: [
      { suffix: 'M+', label: 'Usuarios Pi' },
      { suffix: '+', label: 'Países' },
      { suffix: '%', label: 'Tarifas de Transacción' },
      { suffix: '%', label: 'Seguridad Blockchain' },
    ],
  },
  footer: {
    description: 'Plataforma de viajes global con IA construida sobre Pi Network. Reserva, explora y gana.',
    sections: { explore: 'Explorar', account: 'Cuenta', company: 'Empresa', legal: 'Legal' },
    companyLinks: ['Sobre nosotros', 'Blog', 'Empleo', 'Prensa', 'Contacto'],
    legalLinks: ['Privacidad', 'Términos', 'Cookies', 'Confianza y seguridad', 'Centro de ayuda'],
    newsletter: {
      tag: 'Actualizaciones de Viaje',
      desc: 'Obtén recompensas Pi exclusivas y noticias de destinos.',
      placeholder: 'tu@email.com',
      btn: 'Suscribirse',
    },
    copyright: 'Va Travel. Todos los derechos reservados.',
    poweredBy: 'Impulsado por π Pi Network',
    aiPowered: 'Con IA',
  },
  profile: {
    title: 'Perfil',
    menuBookings: 'Mis Reservas',
    menuPayments: 'Pagos y Billetera',
    menuSettings: 'Configuración',
    menuSaved: 'Lugares Guardados',
    guestName: 'Viajero Invitado',
    welcomeBack: 'Bienvenido de nuevo',
    signInPrompt: 'Inicia sesión para desbloquear todas las funciones',
    signOut: 'Cerrar Sesión',
    signInRegister: 'Iniciar Sesión / Registrarse',
    loyalty: 'Fidelidad',
    goldMember: 'Miembro Oro',
    points: 'puntos',
    earnPoints: 'Reserva para empezar a ganar puntos',
  },
  favorites: {
    emptyTitle: 'Aún no hay lugares guardados',
    emptySub: 'Toca ❤️ en cualquier destino de la página principal para guardarlo aquí',
    emptyBtn: 'Explorar destinos',
    removeSaved: 'Quitar de guardados',
  },
  phase2: {
    packTitle: 'Lista de Equipaje con IA',
    packSub: 'Dile a la IA tu destino — obtén una lista de equipaje personalizada.',
    packDestPlaceholder: 'Destino (ej. Bali)',
    days: 'días',
    packGenerate: 'Generar Lista de Equipaje',
    packGenerating: 'Generando tu lista…',
    packReadyTemplate: '✓ Lista lista para tu viaje de {days} días a {dest}',
    packError: 'No se pudo generar la lista ahora. Inténtalo de nuevo.',
    packStyles: ['🏖️ Playa', '🏙️ Ciudad', '🏔️ Montaña', '💼 Negocios'],
    cmpTitle: 'Comparar Destinos',
    cmpSub: 'Compara dos destinos uno al lado del otro.',
    cmpNow: 'Comparar Ahora',
    cmpAnalyzing: 'Analizando ambos destinos…',
    cmpWinnerTemplate: '🏆 {winner} ofrece mejor relación calidad-precio.',
    cmpCriteria: 'Criterio',
    cmpPrice: '💰 Precio/noche',
    cmpWeather: '🌡️ Clima',
    cmpFood: '🍽️ Gastronomía',
    cmpBeaches: '🏖️ Playas',
    cmpCulture: '🏛️ Cultura',
    cmpSafety: '🛡️ Seguridad',
    groupTitle: 'Planificador de Viajes en Grupo',
    groupSub: 'Añade miembros del grupo — divide los costos de forma justa.',
    memberName: 'Nombre del miembro',
    add: 'Añadir',
    destination: 'Destino',
    totalBudget: 'Presupuesto total $',
    planGroupTrip: 'Planificar Viaje en Grupo',
    groupPlanning: 'Planificando tu viaje en grupo…',
    costSplitTemplate: '✓ División de costos: ${amount}/persona.',
    perPerson: 'Por persona',
    defaultMembers: ['Carlos', 'María'],
    calTitle: 'Calendario Inteligente de Precios',
    calSub: 'Consulta las fechas más económicas en el calendario.',
    openCalendar: 'Abrir Calendario',
    cheap: 'Económico',
    mid: 'Medio',
    high: 'Alto',
    weekdayAbbrev: ['Do','Lu','Ma','Mi','Ju','Vi','Sá'],
    monthNames: ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'],
  },
  aiCards: {
    langName: 'Spanish',
    moodTitle: 'Conserje Emocional con IA',
    moodSub: 'Cuéntame cómo te sientes — la IA encuentra tu destino perfecto.',
    moodPlaceholder: 'O describe tu estado de ánimo libremente…',
    discover: 'Descubrir',
    moodFinding: 'La IA busca tu destino perfecto…',
    moodError: 'No se pudo conectar con el servicio. Inténtalo de nuevo.',
    visaTitle: 'Verificador Inteligente de Visas',
    visaSub: 'Conoce al instante los requisitos de visa para cualquier pasaporte y destino.',
    yourPassport: 'Tu pasaporte',
    destinationLabel: 'Destino',
    checkVisa: 'Verificar Visa',
    visaDisclaimer: 'Estimación de IA, puede no estar actualizada — confirma con la embajada antes de viajar.',
    visaChecking: 'Verificando requisitos de visa…',
    visaError: 'No se pudo conectar con el servicio.',
    priceTitle: 'IA de Precios Predictivos',
    priceSub: 'Pronóstico de precios a 30 días con consejo de reserva de la IA.',
    predict: 'Predecir',
    priceAnalyzing: 'La IA analiza patrones de precios…',
    priceErrorTemplate: 'Mejor ventana de reserva: día {bestIdx} — ahorra hasta {saving}%.',
    voiceTitle: 'Traducción por Voz con IA',
    voiceSub: 'Habla o escribe — la IA traduce al instante.',
    speak: 'Hablar',
    translatePlaceholder: 'O escribe el texto a traducir…',
    translateBtn: 'Traducir',
    translationPlaceholder: 'La traducción aparecerá aquí.',
    translating: 'Traduciendo…',
    translateError: 'Traducción no disponible en este momento.',
    budgetTitle: 'Planificador de Presupuesto con IA',
    budgetSub: 'Ingresa tu presupuesto — la IA lo distribuye inteligentemente.',
    budgetPlaceholder: 'Tu presupuesto en USD',
    plan: 'Planificar',
    enterBudgetPrompt: 'Ingresa tu presupuesto para ver el desglose',
    budgetAnalyzing: 'Analizando…',
    budgetError: 'No se pudo conectar con el servicio.',
    carbonTitle: 'Rastreador de Huella de Carbono',
    carbonSub: 'Calcula las emisiones de tu viaje y compénsalas.',
    from: 'Desde',
    to: 'Hasta',
    economy: 'Económica ✈️',
    business: 'Ejecutiva 🎩',
    firstClass: 'Primera Clase 👑',
    calculate: 'Calcular',
    kgCO2: 'kg CO₂',
    trees: 'Árboles',
    offset: 'Compensación',
    enterTripPrompt: 'Ingresa tu viaje para calcular su huella',
  },
  search: {
    overline: 'Buscar',
    titlePlain: 'Resultados de',
    titleEm: 'Búsqueda',
    placeholder: 'Buscar cualquier cosa...',
    searchBtn: 'Buscar',
    startTitle: 'Comienza a Buscar',
    startSub: 'Escribe un destino, nombre de hotel o atracción arriba.',
    resultsTemplate: '{count} resultados para "{query}"',
    noResultsTemplate: 'No se encontraron resultados para "{query}"',
    nothingFoundTitle: 'Nada Encontrado',
    nothingFoundSub: 'Prueba con otro término de búsqueda.',
    foundTemplate: '{count} encontrados',
    perNightUnit: '/ NOCHE',
    entryUnit: 'ENTRADA',
  },
  home: {
    badge: 'IA Real · Reservas Reales · Pago con Pi',
    heroPart1: 'Viaja', heroPart1Em: true,
    heroPart2: 'Más Inteligente.', heroPart2Em: false,
    heroPart3: 'Vive', heroPart3Em: true,
    heroPart4: 'Más Audaz.', heroPart4Em: false,
    subtitle: 'Planificación con IA, precios en tiempo real, reserva fluida de principio a fin — la plataforma de viajes más completa del mundo.',
    statDestinations: 'Destinos',
    statHotels: 'Hoteles',
    statTravelers: 'Viajeros',
    statLanguages: 'Idiomas',
    tabHotels: 'Hoteles',
    tabFlights: 'Vuelos',
    tabPackages: 'Paquetes',
    tabVisa: 'Visa',
    soon: 'Pronto',
    destinationLabel: 'Destino',
    destinationPlaceholder: '¿A dónde vas?',
    datesLabel: 'Fechas',
    selectDates: 'Elegir fechas',
    guestsLabel: 'Huéspedes',
    guestsValue: '2 Adultos · 1 Habitación',
    searchBtn: 'Buscar con IA',
    flashDeals: 'Ofertas Flash',
    exchangeRates: 'Tipos de Cambio en Vivo',
    popularDestinations: 'Destinos Populares',
    viewAll: 'Ver todo →',
    topHotels: 'Hoteles Mejor Valorados',
    travelerReviews: 'Opiniones de Viajeros',
    more: 'Más →',
    aiFeatures: 'Funciones Exclusivas de IA',
    phase2Features: 'Funciones Fase 2',
    exclusiveToVa: 'Exclusivo de Va Travel',
    priceDrop: 'Bajada de Precio',
    freeCancel: 'Cancelación gratuita',
    instantConfirm: 'Confirmación instantánea',
    bookNow: 'Reservar →',
    fromPrefix: 'Desde ',
    perNight: '/noche',
    ticker: [
      '✈️ Vuelo más barato a Tokio hoy: <strong>$420</strong> desde El Cairo',
      '🏨 <strong>Burj Al Arab</strong> Dubái: 35% de descuento esta semana',
      '🌡️ Maldivas ahora: <strong>29°C ☀️</strong> — momento perfecto',
      '🛂 Turquía sin visa para <strong>90 países</strong> a la llegada',
      '💰 Mejor oferta: Bali 7 días desde <strong>$1,200</strong>',
      '🌍 <strong>Va Travel</strong> ya disponible en 180+ países',
    ],
    categories: ['🔥 Tendencia', '🏖️ Playas', '🏔️ Montañas', '🏙️ Ciudades', '🌿 Naturaleza', '🎭 Cultura', '🍽️ Gastronomía'],
  },
  common: {
    bookNow: 'Reservar',
    viewAll: 'Ver Todo',
    perNight: '/noche',
    perPerson: 'Por Persona',
    freeEntry: 'Entrada Gratis',
    loading: 'Cargando',
    notFound: 'No Encontrado',
    search: 'Buscar',
    filters: 'Filtros',
    apply: 'Aplicar',
    reset: 'Restablecer',
    back: 'Atrás',
    share: 'Compartir',
    save: 'Guardar',
    close: 'Cerrar',
    next: 'Siguiente',
    prev: 'Anterior',
    reviews: 'Reseñas',
    writeReview: 'Escribir Reseña',
    featured: 'Destacado',
    popular: 'Popular',
    comingSoon: 'Próximamente',
  },
  pages: {
    about: { title: 'Sobre Va Travel', subtitle: 'Nuestra Historia' },
    hotels: { title: 'Encuentra Tu Hotel Perfecto', subtitle: 'Explorar', searchPlaceholder: 'Buscar hoteles, ciudades...' },
    attractions: { title: 'Atracciones Increíbles', subtitle: 'Descubrir', searchPlaceholder: 'Buscar atracciones...' },
    restaurants: { title: 'Descubre Grandes Restaurantes', subtitle: 'Gastronomía', searchPlaceholder: 'Buscar restaurantes, cocinas...' },
    bookings: {
      title: 'Mis Reservas',
      empty: 'Aún No Hay Reservas',
      emptyDesc: 'Tus próximos viajes aparecerán aquí.',
      overline: 'Cuenta',
      titleEm: 'Reservas',
      emptyHint: 'Empieza a explorar destinos y haz tu primera reserva.',
      exploreAttractions: 'Atracciones',
      cancel: 'Cancelar',
      cancelling: 'Cancelando…',
      requestRefund: 'Solicitar reembolso',
      requesting: 'Solicitando…',
      refundConfirm: '¿Solicitar el reembolso de esta reserva? Se procesa manualmente y puede tardar unos días.',
      cancelError: 'Esta reserva ya no se puede cancelar.',
      cancelFailed: 'No se pudo cancelar la reserva.',
    },
    dashboard: {
      title: 'Panel',
      greeting: 'Bienvenido',
      overline: 'Panel',
      welcomeTemplate: 'Bienvenido, {name}',
      loading: 'Cargando el panel',
      statBookings: 'Reservas totales',
      statReviews: 'Opiniones escritas',
      statFavorites: 'Lugares guardados',
      recentBookings: 'Reservas recientes',
      quickActions: 'Acciones rápidas',
      findHotels: 'Buscar hoteles',
      myBookings: 'Mis reservas',
      emptyTitle: 'Aún no hay reservas',
      emptyDesc: 'Empieza a explorar y reserva tu primer viaje.',
      testnetLink: 'Prueba A2U (testnet)',
    },
    wallet: {
      title: 'Mi Billetera',
      connect: 'Conectar Pi Wallet',
      connectDesc: 'Conecta tu billetera Pi para ver tu saldo y ganar recompensas.',
      noBrowser: 'Se Requiere Pi Browser',
      overline: 'Pi Network',
      titleEm: 'Billetera',
      piBrowserDesc: 'Abre Va Travel en Pi Browser para acceder a tu billetera.',
      connecting: 'Conectando…',
      piUserLabel: 'Usuario de Pi Network',
      piAccount: 'Cuenta de Pi Network',
      activePayment: 'Pago activo',
      paymentHistory: 'Historial de pagos',
      noTransactions: 'Sin transacciones',
      noTransactionsDesc: 'Tus pagos en Pi aparecerán aquí después de tu primera reserva.',
    },
  },
  account: {
    signInTitle: 'Inicia sesión para continuar',
    signInDesc: 'Esta página muestra tu cuenta: tus reservas y los lugares que guardaste. Inicia sesión y todo estará aquí.',
    signInCta: 'Iniciar sesión',
    loadErrorTitle: 'No se pudo cargar esta página',
    loadErrorDesc: 'La solicitud falló. No se cambió nada. Inténtalo de nuevo en un momento.',
    retry: 'Reintentar',
    unknown: '—',
    exploreHotels: 'Explorar hoteles',
    statusConfirmed: 'Confirmada',
    statusPending: 'Pendiente',
    statusApproved: 'Aprobado',
    statusCompleted: 'Completado',
    statusCancelled: 'Cancelada',
    statusFailed: 'Fallido',
    statusRefundRequested: 'Reembolso solicitado',
    typeHotel: 'Hotel',
    typeAttraction: 'Atracción',
    typeRestaurant: 'Restaurante',
  },
};

const de: Translations = {
  nav: {
    hotels: 'Hotels',
    attractions: 'Attraktionen',
    restaurants: 'Restaurants',
    cities: 'Städte',
    favorites: 'Favoriten',
    profile: 'Profil',
    aiAssistant: 'KI-Assistent',
    signIn: 'Anmelden',
    signUp: 'Registrieren',
    dashboard: 'Dashboard',
    signOut: 'Abmelden',
  },
  header: {
    subtitle: 'Weltweite Reiseplattform',
    piNetwork: 'Pi-Netzwerk',
    piConnected: 'Verbunden',
    notifTitle: 'Benachrichtigungen',
    notifMarkAllRead: 'Alle als gelesen markieren',
    notifEmpty: 'Keine neuen Benachrichtigungen',
  },
  ticker: [
    '✈️ Günstigster Tokio-Flug heute: **420 $** ab Kairo',
    '🏨 **Burj Al Arab** Dubai: 35% Rabatt diese Woche',
    '🌡️ Wetter auf den Malediven: **29°C ☀️**',
    '🛂 Visumfrei für die Türkei aus **90 Ländern**',
    '💰 Bali 7 Tage ab **1.200 $**',
    '🌍 **Va Travel** jetzt in über 180 Ländern verfügbar',
  ],
  bottomNav: {
    home: 'Start',
    explore: 'Entdecken',
    plan: 'Planen',
    ai: 'KI',
    saved: 'Gespeichert',
    me: 'Ich',
  },
  hero: {
    tag: 'Pi-Powered · KI-First · Global',
    heading1: 'Die Welt',
    heading2: 'Wartet',
    heading3: 'auf Sie',
    subheading: 'Entdecken Sie außergewöhnliche Reiseziele. Buchen mit Pi. KI-ausgewählte Erlebnisse.',
    searchPlaceholder: {
      hotels: 'Hotels suchen…',
      attractions: 'Attraktionen suchen…',
      restaurants: 'Restaurants suchen…',
      ai: 'KI fragen…',
    },
    search: 'Suchen',
    stats: {
      countries: 'Länder',
      properties: 'Unterkünfte',
      travelers: 'Reisende',
      payments: 'Pi-Zahlungen',
    },
  },
  features: {
    sectionTag: 'Warum Va Travel',
    sectionTitle1: 'Reisen',
    sectionTitle2: 'Neu Gedacht',
    items: [
      { title: 'KI-kuratierte Reisen', desc: 'Personalisierte Empfehlungen von Claude AI, die Ihre Präferenzen lernt.' },
      { title: 'Globale Reichweite', desc: 'Über 180 Länder, 50.000+ Unterkünfte und Millionen von Erlebnissen.' },
      { title: 'Pi-Zahlungen', desc: 'Hotels, Touren und Restaurants nahtlos mit Pi Network buchen.' },
      { title: 'Verifizierte Angebote', desc: 'Jede Unterkunft wird manuell überprüft für höchste Qualitätsstandards.' },
      { title: 'Sofortbuchung', desc: 'Echtzeit-Verfügbarkeit und bestätigte Reservierungen in Sekunden.' },
      { title: 'Concierge-Support', desc: '24/7 mehrsprachiger Support von menschlichen Experten und KI.' },
    ],
  },
  destinations: {
    sectionTag: 'Beliebte Reiseziele',
    sectionTitle1: 'Wohin Geht',
    sectionTitle2: 'Die Reise?',
    viewAll: 'Alle Anzeigen',
  },
  howItWorks: {
    sectionTag: 'Wie Es Funktioniert',
    sectionTitle1: 'Vier Schritte zum',
    sectionTitle2: 'Abenteuer',
    steps: [
      { num: '01', title: 'Konto Erstellen', desc: 'Registrieren Sie sich mit Ihrem Pi Wallet in Sekunden. Keine Kreditkarte.' },
      { num: '02', title: 'Entdecken', desc: 'Durchsuchen Sie KI-ausgewählte Hotels, Restaurants und Attraktionen.' },
      { num: '03', title: 'Mit Pi Buchen', desc: 'Zahlen Sie nahtlos mit Pi Network — die zugänglichste Krypto der Welt.' },
      { num: '04', title: 'Reisen & Verdienen', desc: 'Genießen Sie Ihre Reise und verdienen Sie Pi-Prämien für jede Buchung.' },
    ],
    stats: {
      bookingTime: '< 60s',
      bookingTimeLabel: 'Durchschnittliche Buchungszeit',
      hiddenFees: '0%',
      hiddenFeesLabel: 'Versteckte Gebühren',
      support: '24/7',
      supportLabel: 'Support verfügbar',
    },
  },
  piIntegration: {
    sectionTag: 'Pi Network Integration',
    sectionTitle: 'Mit Pi Bezahlen',
    subheading: 'Va Travel ist eine der ersten Luxusreiseplattformen, die nativ mit Pi Network integriert ist.',
    pillars: [
      { title: 'Pi-Prämien Verdienen', desc: 'Erhalten Sie Pi für jede Buchung, Bewertung und Empfehlung.' },
      { title: 'Sichere Zahlungen', desc: 'Die Pi-Blockchain stellt sicher, dass jede Transaktion transparent ist.' },
      { title: 'Globale Akzeptanz', desc: 'Nutzen Sie Pi bei Tausenden von verifizierten Unterkünften weltweit.' },
      { title: 'Wachsendes Ökosystem', desc: 'Teil der größten Krypto-Community der Welt mit 47M+ aktiven Nutzern.' },
    ],
    steps: [
      'Verbinden Sie Ihr Pi Wallet mit Ihrem Va Travel-Konto.',
      'Durchsuchen und wählen Sie aus Tausenden verifizierten Angeboten.',
      'Bestätigen Sie Ihre Buchung — zahlen Sie sofort mit Pi.',
      'Reisen, Prämien verdienen und verifizierte Bewertungen hinterlassen.',
    ],
    connectBtn: 'Pi Wallet Verbinden',
    stats: [
      { suffix: 'M+', label: 'Pi-Nutzer' },
      { suffix: '+', label: 'Länder' },
      { suffix: '%', label: 'Transaktionsgebühren' },
      { suffix: '%', label: 'Blockchain-Gesichert' },
    ],
  },
  footer: {
    description: 'KI-gestützte globale Reiseplattform auf Pi Network. Buchen, entdecken und verdienen.',
    sections: { explore: 'Entdecken', account: 'Konto', company: 'Unternehmen', legal: 'Rechtliches' },
    companyLinks: ['Über uns', 'Blog', 'Karriere', 'Presse', 'Kontakt'],
    legalLinks: ['Datenschutz', 'Nutzungsbedingungen', 'Cookies', 'Vertrauen & Sicherheit', 'Hilfecenter'],
    newsletter: {
      tag: 'Reise-Updates',
      desc: 'Erhalten Sie exklusive Pi-Prämien und Reiseziel-News.',
      placeholder: 'ihre@email.com',
      btn: 'Abonnieren',
    },
    copyright: 'Va Travel. Alle Rechte vorbehalten.',
    poweredBy: 'Powered by π Pi Network',
    aiPowered: 'KI-Gestützt',
  },
  profile: {
    title: 'Profil',
    menuBookings: 'Meine Buchungen',
    menuPayments: 'Zahlungen & Wallet',
    menuSettings: 'Einstellungen',
    menuSaved: 'Gespeicherte Orte',
    guestName: 'Gastreisender',
    welcomeBack: 'Willkommen zurück',
    signInPrompt: 'Melde dich an, um alle Funktionen freizuschalten',
    signOut: 'Abmelden',
    signInRegister: 'Anmelden / Registrieren',
    loyalty: 'Treueprogramm',
    goldMember: 'Gold-Mitglied',
    points: 'Punkte',
    earnPoints: 'Buche jetzt, um Punkte zu sammeln',
  },
  favorites: {
    emptyTitle: 'Noch keine gespeicherten Orte',
    emptySub: 'Tippe auf ❤️ bei einem Reiseziel auf der Startseite, um es hier zu speichern',
    emptyBtn: 'Reiseziele entdecken',
    removeSaved: 'Aus Favoriten entfernen',
  },
  phase2: {
    packTitle: 'KI-Packliste',
    packSub: 'Nenne der KI dein Reiseziel — erhalte eine personalisierte Packliste.',
    packDestPlaceholder: 'Reiseziel (z.B. Bali)',
    days: 'Tage',
    packGenerate: 'Packliste erstellen',
    packGenerating: 'Deine Liste wird erstellt…',
    packReadyTemplate: '✓ Liste für deine {days}-tägige Reise nach {dest} ist fertig',
    packError: 'Liste konnte gerade nicht erstellt werden. Bitte versuche es erneut.',
    packStyles: ['🏖️ Strand', '🏙️ Stadt', '🏔️ Berge', '💼 Business'],
    cmpTitle: 'Reiseziel-Vergleich',
    cmpSub: 'Vergleiche zwei Reiseziele nebeneinander.',
    cmpNow: 'Jetzt vergleichen',
    cmpAnalyzing: 'Beide Reiseziele werden analysiert…',
    cmpWinnerTemplate: '🏆 {winner} bietet preislich das bessere Gesamtpaket.',
    cmpCriteria: 'Kriterium',
    cmpPrice: '💰 Preis/Nacht',
    cmpWeather: '🌡️ Wetter',
    cmpFood: '🍽️ Küche',
    cmpBeaches: '🏖️ Strände',
    cmpCulture: '🏛️ Kultur',
    cmpSafety: '🛡️ Sicherheit',
    groupTitle: 'Gruppenreise-Planer',
    groupSub: 'Füge Gruppenmitglieder hinzu — teile die Kosten fair auf.',
    memberName: 'Name des Mitglieds',
    add: 'Hinzufügen',
    destination: 'Reiseziel',
    totalBudget: 'Gesamtbudget $',
    planGroupTrip: 'Gruppenreise planen',
    groupPlanning: 'Deine Gruppenreise wird geplant…',
    costSplitTemplate: '✓ Kostenaufteilung: ${amount}/Person.',
    perPerson: 'Pro Person',
    defaultMembers: ['Lukas', 'Anna'],
    calTitle: 'Intelligenter Preiskalender',
    calSub: 'Finde die günstigsten Termine im Kalender.',
    openCalendar: 'Kalender öffnen',
    cheap: 'Günstig',
    mid: 'Mittel',
    high: 'Hoch',
    weekdayAbbrev: ['So','Mo','Di','Mi','Do','Fr','Sa'],
    monthNames: ['Jan','Feb','Mär','Apr','Mai','Jun','Jul','Aug','Sep','Okt','Nov','Dez'],
  },
  aiCards: {
    langName: 'German',
    moodTitle: 'Emotionaler KI-Concierge',
    moodSub: 'Sag mir, wie du dich fühlst — die KI findet dein perfektes Reiseziel.',
    moodPlaceholder: 'Oder beschreibe deine Stimmung frei…',
    discover: 'Entdecken',
    moodFinding: 'KI sucht dein perfektes Reiseziel…',
    moodError: 'Der Dienst konnte nicht erreicht werden. Bitte versuche es erneut.',
    visaTitle: 'Intelligenter Visa-Checker',
    visaSub: 'Erfahre sofort die Visabestimmungen für jeden Pass & jedes Reiseziel.',
    yourPassport: 'Dein Reisepass',
    destinationLabel: 'Reiseziel',
    checkVisa: 'Visum prüfen',
    visaDisclaimer: 'KI-Schätzung, evtl. nicht aktuell — vor der Reise bei der Botschaft prüfen.',
    visaChecking: 'Visabestimmungen werden geprüft…',
    visaError: 'Der Dienst konnte gerade nicht erreicht werden.',
    priceTitle: 'KI-Preisprognose',
    priceSub: '30-Tage-Preisprognose mit KI-Buchungstipp.',
    predict: 'Vorhersagen',
    priceAnalyzing: 'KI analysiert Preismuster…',
    priceErrorTemplate: 'Bestes Buchungsfenster: Tag {bestIdx} — spare bis zu {saving}%.',
    voiceTitle: 'Sprach-KI-Übersetzung',
    voiceSub: 'Sprich oder tippe — die KI übersetzt sofort.',
    speak: 'Sprechen',
    translatePlaceholder: 'Oder Text zum Übersetzen eingeben…',
    translateBtn: 'Übersetzen',
    translationPlaceholder: 'Die Übersetzung erscheint hier.',
    translating: 'Übersetzen…',
    translateError: 'Übersetzung gerade nicht verfügbar.',
    budgetTitle: 'KI-Budgetplaner',
    budgetSub: 'Gib dein Budget ein — die KI teilt es klug auf.',
    budgetPlaceholder: 'Dein Budget in USD',
    plan: 'Planen',
    enterBudgetPrompt: 'Gib dein Budget ein, um die Aufteilung zu sehen',
    budgetAnalyzing: 'Analysiere…',
    budgetError: 'Der Dienst konnte gerade nicht erreicht werden.',
    carbonTitle: 'CO₂-Fußabdruck-Tracker',
    carbonSub: 'Berechne die Emissionen deiner Reise und gleiche sie aus.',
    from: 'Von',
    to: 'Nach',
    economy: 'Economy ✈️',
    business: 'Business 🎩',
    firstClass: 'Erste Klasse 👑',
    calculate: 'Berechnen',
    kgCO2: 'kg CO₂',
    trees: 'Bäume',
    offset: 'Ausgleich',
    enterTripPrompt: 'Gib deine Reise ein, um den Fußabdruck zu berechnen',
  },
  search: {
    overline: 'Suche',
    titlePlain: 'Deine',
    titleEm: 'Suchergebnisse',
    placeholder: 'Alles durchsuchen...',
    searchBtn: 'Suchen',
    startTitle: 'Suche starten',
    startSub: 'Gib oben ein Reiseziel, einen Hotelnamen oder eine Attraktion ein.',
    resultsTemplate: '{count} Ergebnisse für „{query}"',
    noResultsTemplate: 'Keine Ergebnisse für „{query}"',
    nothingFoundTitle: 'Nichts Gefunden',
    nothingFoundSub: 'Versuche einen anderen Suchbegriff.',
    foundTemplate: '{count} gefunden',
    perNightUnit: '/ NACHT',
    entryUnit: 'EINTRITT',
  },
  home: {
    badge: 'Echte KI · Echte Buchungen · Zahlung mit Pi',
    heroPart1: 'Reise', heroPart1Em: true,
    heroPart2: 'Klüger.', heroPart2Em: false,
    heroPart3: 'Lebe', heroPart3Em: true,
    heroPart4: 'Mutiger.', heroPart4Em: false,
    subtitle: 'KI-gestützte Planung, Echtzeitpreise, nahtlose Buchung von Anfang bis Ende — die vollständigste Reiseplattform der Welt.',
    statDestinations: 'Ziele',
    statHotels: 'Hotels',
    statTravelers: 'Reisende',
    statLanguages: 'Sprachen',
    tabHotels: 'Hotels',
    tabFlights: 'Flüge',
    tabPackages: 'Pakete',
    tabVisa: 'Visum',
    soon: 'Bald',
    destinationLabel: 'Reiseziel',
    destinationPlaceholder: 'Wohin geht die Reise?',
    datesLabel: 'Daten',
    selectDates: 'Daten auswählen',
    guestsLabel: 'Gäste',
    guestsValue: '2 Erwachsene · 1 Zimmer',
    searchBtn: 'Mit KI suchen',
    flashDeals: 'Blitzangebote',
    exchangeRates: 'Live-Wechselkurse',
    popularDestinations: 'Beliebte Reiseziele',
    viewAll: 'Alle anzeigen →',
    topHotels: 'Bestbewertete Hotels',
    travelerReviews: 'Reisebewertungen',
    more: 'Mehr →',
    aiFeatures: 'Exklusive KI-Funktionen',
    phase2Features: 'Phase-2-Funktionen',
    exclusiveToVa: 'Exklusiv bei Va Travel',
    priceDrop: 'Preissenkung',
    freeCancel: 'Kostenlose Stornierung',
    instantConfirm: 'Sofortige Bestätigung',
    bookNow: 'Buchen →',
    fromPrefix: 'Ab ',
    perNight: '/Nacht',
    ticker: [
      '✈️ Günstigster Tokio-Flug heute: <strong>$420</strong> ab Kairo',
      '🏨 <strong>Burj Al Arab</strong> Dubai: 35% Rabatt diese Woche',
      '🌡️ Malediven jetzt: <strong>29°C ☀️</strong> — perfekte Reisezeit',
      '🛂 Türkei visumfrei für <strong>90 Länder</strong> bei Ankunft',
      '💰 Bestes Angebot: Bali 7 Tage ab <strong>$1.200</strong>',
      '🌍 <strong>Va Travel</strong> jetzt in 180+ Ländern verfügbar',
    ],
    categories: ['🔥 Angesagt', '🏖️ Strände', '🏔️ Berge', '🏙️ Städte', '🌿 Natur', '🎭 Kultur', '🍽️ Kulinarik'],
  },
  common: {
    bookNow: 'Jetzt Buchen',
    viewAll: 'Alle Anzeigen',
    perNight: '/Nacht',
    perPerson: 'Pro Person',
    freeEntry: 'Kostenloser Eintritt',
    loading: 'Laden',
    notFound: 'Nicht Gefunden',
    search: 'Suchen',
    filters: 'Filter',
    apply: 'Anwenden',
    reset: 'Zurücksetzen',
    back: 'Zurück',
    share: 'Teilen',
    save: 'Speichern',
    close: 'Schließen',
    next: 'Weiter',
    prev: 'Zurück',
    reviews: 'Bewertungen',
    writeReview: 'Bewertung Schreiben',
    featured: 'Empfohlen',
    popular: 'Beliebt',
    comingSoon: 'Demnächst',
  },
  pages: {
    about: { title: 'Über Va Travel', subtitle: 'Unsere Geschichte' },
    hotels: { title: 'Finden Sie Ihr Perfektes Hotel', subtitle: 'Entdecken', searchPlaceholder: 'Hotels, Städte suchen...' },
    attractions: { title: 'Tolle Attraktionen', subtitle: 'Entdecken', searchPlaceholder: 'Attraktionen suchen...' },
    restaurants: { title: 'Entdecken Sie Tolle Restaurants', subtitle: 'Kulinarik', searchPlaceholder: 'Restaurants, Küchen suchen...' },
    bookings: {
      title: 'Meine Buchungen',
      empty: 'Noch Keine Buchungen',
      emptyDesc: 'Ihre bevorstehenden Reisen erscheinen hier.',
      overline: 'Konto',
      titleEm: 'Buchungen',
      emptyHint: 'Entdecken Sie Ziele und tätigen Sie Ihre erste Buchung.',
      exploreAttractions: 'Sehenswürdigkeiten',
      cancel: 'Stornieren',
      cancelling: 'Wird storniert…',
      requestRefund: 'Erstattung anfragen',
      requesting: 'Anfrage läuft…',
      refundConfirm: 'Erstattung für diese Buchung anfragen? Sie wird manuell bearbeitet und kann einige Tage dauern.',
      cancelError: 'Diese Buchung kann nicht mehr storniert werden.',
      cancelFailed: 'Stornierung fehlgeschlagen.',
    },
    dashboard: {
      title: 'Dashboard',
      greeting: 'Willkommen',
      overline: 'Dashboard',
      welcomeTemplate: 'Willkommen, {name}',
      loading: 'Dashboard wird geladen',
      statBookings: 'Buchungen gesamt',
      statReviews: 'Geschriebene Bewertungen',
      statFavorites: 'Gespeicherte Orte',
      recentBookings: 'Letzte Buchungen',
      quickActions: 'Schnellaktionen',
      findHotels: 'Hotels finden',
      myBookings: 'Meine Buchungen',
      emptyTitle: 'Noch keine Buchungen',
      emptyDesc: 'Beginnen Sie zu entdecken und buchen Sie Ihre erste Reise.',
      testnetLink: 'A2U-Test (Testnet)',
    },
    wallet: {
      title: 'Mein Wallet',
      connect: 'Pi Wallet Verbinden',
      connectDesc: 'Verbinden Sie Ihr Pi-Wallet, um Ihr Guthaben zu sehen und Prämien zu verdienen.',
      noBrowser: 'Pi Browser Erforderlich',
      overline: 'Pi Network',
      titleEm: 'Wallet',
      piBrowserDesc: 'Öffnen Sie Va Travel im Pi Browser, um auf Ihr Wallet zuzugreifen.',
      connecting: 'Verbinden…',
      piUserLabel: 'Pi-Network-Benutzer',
      piAccount: 'Pi-Network-Konto',
      activePayment: 'Aktive Zahlung',
      paymentHistory: 'Zahlungsverlauf',
      noTransactions: 'Keine Transaktionen',
      noTransactionsDesc: 'Ihre Pi-Zahlungen erscheinen hier nach Ihrer ersten Buchung.',
    },
  },
  account: {
    signInTitle: 'Melden Sie sich an, um fortzufahren',
    signInDesc: 'Diese Seite zeigt Ihr Konto: Ihre Buchungen und gespeicherten Orte. Melden Sie sich an, dann ist alles hier.',
    signInCta: 'Anmelden',
    loadErrorTitle: 'Diese Seite wurde nicht geladen',
    loadErrorDesc: 'Die Anfrage ist fehlgeschlagen. Es wurde nichts geändert. Versuchen Sie es gleich noch einmal.',
    retry: 'Erneut versuchen',
    unknown: '—',
    exploreHotels: 'Hotels entdecken',
    statusConfirmed: 'Bestätigt',
    statusPending: 'Ausstehend',
    statusApproved: 'Genehmigt',
    statusCompleted: 'Abgeschlossen',
    statusCancelled: 'Storniert',
    statusFailed: 'Fehlgeschlagen',
    statusRefundRequested: 'Erstattung angefragt',
    typeHotel: 'Hotel',
    typeAttraction: 'Sehenswürdigkeit',
    typeRestaurant: 'Restaurant',
  },
};

const zh: Translations = {
  nav: {
    hotels: '酒店',
    attractions: '景点',
    restaurants: '餐厅',
    cities: '城市',
    favorites: '收藏',
    profile: '个人资料',
    aiAssistant: 'AI助手',
    signIn: '登录',
    signUp: '注册',
    dashboard: '控制台',
    signOut: '退出',
  },
  header: {
    subtitle: '世界级旅行平台',
    piNetwork: 'Pi 网络',
    piConnected: '已连接',
    notifTitle: '通知',
    notifMarkAllRead: '全部标为已读',
    notifEmpty: '暂无新通知',
  },
  ticker: [
    '✈️ 今日东京最便宜航班：从开罗出发 **$420**',
    '🏨 迪拜**帆船酒店**：本周8折优惠',
    '🌡️ 马尔代夫天气：**29°C ☀️**',
    '🛂 土耳其对**90个国家**免签',
    '💰 巴厘岛7天起价 **$1,200**',
    '🌍 **Va Travel** 已覆盖180多个国家',
  ],
  bottomNav: {
    home: '首页',
    explore: '探索',
    plan: '计划',
    ai: 'AI',
    saved: '收藏',
    me: '我的',
  },
  hero: {
    tag: 'Pi驱动 · AI优先 · 全球',
    heading1: '世界',
    heading2: '等待着您',
    heading3: '',
    subheading: '探索非凡目的地。用Pi预订。AI精选的旅行体验。',
    searchPlaceholder: {
      hotels: '搜索酒店…',
      attractions: '搜索景点…',
      restaurants: '搜索餐厅…',
      ai: '询问AI…',
    },
    search: '搜索',
    stats: {
      countries: '个国家',
      properties: '个房源',
      travelers: '位旅行者',
      payments: 'Pi支付',
    },
  },
  features: {
    sectionTag: '为什么选择Va Travel',
    sectionTitle1: '旅行',
    sectionTitle2: '重新想象',
    items: [
      { title: 'AI精选旅行', desc: 'Claude AI提供的个性化推荐，学习您的偏好。' },
      { title: '全球覆盖', desc: '180+个国家，50,000+房源，数百万体验触手可及。' },
      { title: 'Pi支付', desc: '使用Pi Network无缝预订酒店、游览和餐饮。' },
      { title: '认证房源', desc: '每个房源都经过人工审核，确保最高质量标准。' },
      { title: '即时预订', desc: '实时可用性和几秒内确认的预订。' },
      { title: '礼宾支持', desc: '人类专家和AI提供24/7多语言支持。' },
    ],
  },
  destinations: {
    sectionTag: '热门目的地',
    sectionTitle1: '您要去',
    sectionTitle2: '哪里？',
    viewAll: '查看全部',
  },
  howItWorks: {
    sectionTag: '如何运作',
    sectionTitle1: '四步走向',
    sectionTitle2: '冒险',
    steps: [
      { num: '01', title: '创建账户', desc: '用Pi钱包几秒注册。无需信用卡。' },
      { num: '02', title: '探索', desc: '浏览AI精选的全球酒店、餐厅和景点。' },
      { num: '03', title: '用Pi预订', desc: '使用Pi Network无缝支付——世界上最易用的加密货币。' },
      { num: '04', title: '旅行并赚取', desc: '享受旅程，为每次预订和评价赚取Pi奖励。' },
    ],
    stats: {
      bookingTime: '< 60秒',
      bookingTimeLabel: '平均预订时间',
      hiddenFees: '0%',
      hiddenFeesLabel: '隐藏费用',
      support: '24/7',
      supportLabel: '支持可用',
    },
  },
  piIntegration: {
    sectionTag: 'Pi Network集成',
    sectionTitle: '用Pi支付',
    subheading: 'Va Travel是首批原生集成Pi Network支付的豪华旅行平台之一。',
    pillars: [
      { title: '赚取Pi奖励', desc: '每次预订、评价和推荐都能获得Pi。' },
      { title: '安全支付', desc: 'Pi区块链确保每笔交易透明防篡改。' },
      { title: '全球通用', desc: '在全球数千个认证房源和体验中使用Pi。' },
      { title: '不断增长的生态系统', desc: '加入拥有47M+活跃用户的全球最大加密社区。' },
    ],
    steps: [
      '将Pi钱包连接到Va Travel账户。',
      '从数千个认证房源中浏览选择。',
      '确认预订——用Pi即时支付。',
      '旅行、赚取奖励、留下认证评价。',
    ],
    connectBtn: '连接Pi钱包',
    stats: [
      { suffix: 'M+', label: 'Pi用户' },
      { suffix: '+', label: '国家' },
      { suffix: '%', label: '交易手续费' },
      { suffix: '%', label: '区块链保障' },
    ],
  },
  footer: {
    description: '基于Pi Network的AI驱动全球旅行平台。预订、探索并赚取Pi奖励。',
    sections: { explore: '探索', account: '账户', company: '公司', legal: '法律' },
    companyLinks: ['关于我们', '博客', '招聘', '媒体', '联系我们'],
    legalLinks: ['隐私政策', '服务条款', 'Cookie 政策', '信任与安全', '帮助中心'],
    newsletter: {
      tag: '旅行资讯',
      desc: '获取专属Pi奖励和目的地新闻。',
      placeholder: '您的@邮箱.com',
      btn: '订阅',
    },
    copyright: 'Va Travel. 保留所有权利。',
    poweredBy: '由 π Pi Network 驱动',
    aiPowered: 'AI驱动',
  },
  profile: {
    title: '个人资料',
    menuBookings: '我的预订',
    menuPayments: '支付与钱包',
    menuSettings: '设置',
    menuSaved: '收藏的地点',
    guestName: '访客旅行者',
    welcomeBack: '欢迎回来',
    signInPrompt: '登录以解锁所有功能',
    signOut: '退出登录',
    signInRegister: '登录 / 注册',
    loyalty: '会员权益',
    goldMember: '黄金会员',
    points: '积分',
    earnPoints: '预订即可开始赚取积分',
  },
  favorites: {
    emptyTitle: '暂无收藏地点',
    emptySub: '在首页任意目的地上点击 ❤️ 即可保存到这里',
    emptyBtn: '探索目的地',
    removeSaved: '从收藏中移除',
  },
  phase2: {
    packTitle: 'AI打包清单',
    packSub: '告诉AI您的目的地——获取个性化打包清单。',
    packDestPlaceholder: '目的地（例如：巴厘岛）',
    days: '天',
    packGenerate: '生成打包清单',
    packGenerating: '正在生成您的清单…',
    packReadyTemplate: '✓ 已为您前往{dest}的{days}天旅行生成清单',
    packError: '暂时无法生成清单，请重试。',
    packStyles: ['🏖️ 海滩', '🏙️ 城市', '🏔️ 山地', '💼 商务'],
    cmpTitle: '目的地对比',
    cmpSub: '并排比较两个目的地。',
    cmpNow: '立即对比',
    cmpAnalyzing: '正在分析两个目的地…',
    cmpWinnerTemplate: '🏆 从价格来看，{winner}性价比更高。',
    cmpCriteria: '对比项',
    cmpPrice: '💰 每晚价格',
    cmpWeather: '🌡️ 天气',
    cmpFood: '🍽️ 美食',
    cmpBeaches: '🏖️ 海滩',
    cmpCulture: '🏛️ 文化',
    cmpSafety: '🛡️ 安全',
    groupTitle: '团体旅行规划',
    groupSub: '添加团队成员——公平分摊费用。',
    memberName: '成员姓名',
    add: '添加',
    destination: '目的地',
    totalBudget: '总预算 $',
    planGroupTrip: '规划团体旅行',
    groupPlanning: '正在规划您的团体旅行…',
    costSplitTemplate: '✓ 费用分摊：每人${amount}。',
    perPerson: '每人',
    defaultMembers: ['小明', '小红'],
    calTitle: '智能价格日历',
    calSub: '在日历中查看最便宜的日期。',
    openCalendar: '打开日历',
    cheap: '便宜',
    mid: '中等',
    high: '较贵',
    weekdayAbbrev: ['日','一','二','三','四','五','六'],
    monthNames: ['1月','2月','3月','4月','5月','6月','7月','8月','9月','10月','11月','12月'],
  },
  aiCards: {
    langName: 'Chinese',
    moodTitle: '情感AI管家',
    moodSub: '告诉我您的心情——AI为您找到理想的目的地。',
    moodPlaceholder: '或自由描述您的心情…',
    discover: '发现',
    moodFinding: 'AI正在寻找您的理想目的地…',
    moodError: '暂时无法连接服务，请重试。',
    visaTitle: '智能签证查询',
    visaSub: '即时了解任何护照和目的地的签证要求。',
    yourPassport: '您的护照',
    destinationLabel: '目的地',
    checkVisa: '查询签证',
    visaDisclaimer: 'AI预估信息，可能非最新——出行前请与使馆确认。',
    visaChecking: '正在查询签证要求…',
    visaError: '暂时无法连接服务。',
    priceTitle: 'AI价格预测',
    priceSub: '30天价格预测及AI预订建议。',
    predict: '预测',
    priceAnalyzing: 'AI正在分析价格趋势…',
    priceErrorTemplate: '最佳预订时机：{bestIdx}天后——最高可省{saving}%。',
    voiceTitle: '语音AI翻译',
    voiceSub: '说话或输入文字——AI即时翻译。',
    speak: '说话',
    translatePlaceholder: '或输入要翻译的文字…',
    translateBtn: '翻译',
    translationPlaceholder: '译文将显示在这里。',
    translating: '翻译中…',
    translateError: '暂时无法翻译。',
    budgetTitle: 'AI预算规划',
    budgetSub: '输入您的预算——AI智能为您分配。',
    budgetPlaceholder: '您的预算（美元）',
    plan: '规划',
    enterBudgetPrompt: '输入预算即可查看分配明细',
    budgetAnalyzing: '分析中…',
    budgetError: '暂时无法连接服务。',
    carbonTitle: '碳足迹追踪器',
    carbonSub: '计算您旅行的碳排放并进行抵消。',
    from: '出发地',
    to: '目的地',
    economy: '经济舱 ✈️',
    business: '商务舱 🎩',
    firstClass: '头等舱 👑',
    calculate: '计算',
    kgCO2: '千克CO₂',
    trees: '棵树',
    offset: '抵消',
    enterTripPrompt: '输入行程即可计算碳足迹',
  },
  search: {
    overline: '搜索',
    titlePlain: '搜索',
    titleEm: '结果',
    placeholder: '搜索任何内容...',
    searchBtn: '搜索',
    startTitle: '开始搜索',
    startSub: '在上方输入目的地、酒店名称或景点。',
    resultsTemplate: '找到 {count} 条 "{query}" 的结果',
    noResultsTemplate: '未找到 "{query}" 的相关结果',
    nothingFoundTitle: '未找到结果',
    nothingFoundSub: '请尝试其他搜索词。',
    foundTemplate: '找到 {count} 个',
    perNightUnit: '/ 晚',
    entryUnit: '门票',
  },
  home: {
    badge: '真实AI · 真实预订 · 使用Pi支付',
    heroPart1: '智慧', heroPart1Em: true,
    heroPart2: '出行。', heroPart2Em: false,
    heroPart3: '大胆', heroPart3Em: true,
    heroPart4: '生活。', heroPart4Em: false,
    subtitle: 'AI智能规划、实时价格、端到端无缝预订——全球最完整的旅行平台。',
    statDestinations: '目的地',
    statHotels: '酒店',
    statTravelers: '旅行者',
    statLanguages: '语言',
    tabHotels: '酒店',
    tabFlights: '航班',
    tabPackages: '套餐',
    tabVisa: '签证',
    soon: '即将上线',
    destinationLabel: '目的地',
    destinationPlaceholder: '您想去哪里？',
    datesLabel: '日期',
    selectDates: '选择日期',
    guestsLabel: '入住人数',
    guestsValue: '2位成人 · 1间房',
    searchBtn: 'AI智能搜索',
    flashDeals: '限时特惠',
    exchangeRates: '实时汇率',
    popularDestinations: '热门目的地',
    viewAll: '查看全部 →',
    topHotels: '评分最高酒店',
    travelerReviews: '旅客评价',
    more: '更多 →',
    aiFeatures: '专属AI功能',
    phase2Features: '第二阶段功能',
    exclusiveToVa: 'Va Travel 独家',
    priceDrop: '降价',
    freeCancel: '免费取消',
    instantConfirm: '即时确认',
    bookNow: '预订 →',
    fromPrefix: '起价 ',
    perNight: '/晚',
    ticker: [
      '✈️ 今日东京最低机票：从开罗出发 <strong>$420</strong>',
      '🏨 迪拜<strong>阿拉伯塔酒店</strong>：本周8.5折',
      '🌡️ 马尔代夫实时天气：<strong>29°C ☀️</strong> — 出行绝佳时机',
      '🛂 土耳其对<strong>90个国家</strong>落地免签',
      '💰 超值优惠：巴厘岛7天仅需 <strong>$1,200</strong> 起',
      '🌍 <strong>Va Travel</strong> 现已覆盖180+国家',
    ],
    categories: ['🔥 热门', '🏖️ 海滩', '🏔️ 山脉', '🏙️ 城市', '🌿 自然', '🎭 文化', '🍽️ 美食'],
  },
  common: {
    bookNow: '立即预订',
    viewAll: '查看全部',
    perNight: '/晚',
    perPerson: '每人',
    freeEntry: '免费入场',
    loading: '加载中',
    notFound: '未找到',
    search: '搜索',
    filters: '筛选',
    apply: '应用',
    reset: '重置',
    back: '返回',
    share: '分享',
    save: '保存',
    close: '关闭',
    next: '下一页',
    prev: '上一页',
    reviews: '评价',
    writeReview: '写评价',
    featured: '精选',
    popular: '热门',
    comingSoon: '即将推出',
  },
  pages: {
    about: { title: '关于Va Travel', subtitle: '我们的故事' },
    hotels: { title: '寻找您的完美酒店', subtitle: '探索', searchPlaceholder: '搜索酒店、城市...' },
    attractions: { title: '精彩景点', subtitle: '发现', searchPlaceholder: '搜索景点...' },
    restaurants: { title: '探索精彩餐厅', subtitle: '美食', searchPlaceholder: '搜索餐厅、菜系...' },
    bookings: {
      title: '我的预订',
      empty: '暂无预订',
      emptyDesc: '您即将到来的旅程将显示在这里。',
      overline: '账户',
      titleEm: '预订',
      emptyHint: '开始探索目的地并完成您的第一次预订。',
      exploreAttractions: '景点',
      cancel: '取消',
      cancelling: '正在取消…',
      requestRefund: '申请退款',
      requesting: '正在申请…',
      refundConfirm: '要为这笔预订申请退款吗？退款由人工处理，可能需要几天时间。',
      cancelError: '此预订已无法取消。',
      cancelFailed: '取消失败。',
    },
    dashboard: {
      title: '控制台',
      greeting: '欢迎',
      overline: '控制台',
      welcomeTemplate: '欢迎，{name}',
      loading: '正在加载控制台',
      statBookings: '预订总数',
      statReviews: '已写评价',
      statFavorites: '收藏地点',
      recentBookings: '最近预订',
      quickActions: '快捷操作',
      findHotels: '查找酒店',
      myBookings: '我的预订',
      emptyTitle: '暂无预订',
      emptyDesc: '开始探索并预订您的第一次旅行。',
      testnetLink: 'A2U 测试（测试网）',
    },
    wallet: {
      title: '我的钱包',
      connect: '连接Pi钱包',
      connectDesc: '连接Pi钱包以查看余额并在每次预订中赚取返现。',
      noBrowser: '需要Pi浏览器',
      overline: 'Pi 网络',
      titleEm: '钱包',
      piBrowserDesc: '请在 Pi 浏览器中打开 Va Travel 以访问您的钱包。',
      connecting: '连接中…',
      piUserLabel: 'Pi 网络用户',
      piAccount: 'Pi 网络账户',
      activePayment: '进行中的支付',
      paymentHistory: '支付记录',
      noTransactions: '暂无交易',
      noTransactionsDesc: '您的 Pi 支付将在首次预订后显示在这里。',
    },
  },
  account: {
    signInTitle: '登录后继续',
    signInDesc: '此页面显示您自己的账户：您的预订和收藏的地点。登录后即可看到。',
    signInCta: '登录',
    loadErrorTitle: '此页面未能加载',
    loadErrorDesc: '请求失败，未做任何更改。请稍后再试。',
    retry: '重试',
    unknown: '—',
    exploreHotels: '浏览酒店',
    statusConfirmed: '已确认',
    statusPending: '待处理',
    statusApproved: '已批准',
    statusCompleted: '已完成',
    statusCancelled: '已取消',
    statusFailed: '失败',
    statusRefundRequested: '已申请退款',
    typeHotel: '酒店',
    typeAttraction: '景点',
    typeRestaurant: '餐厅',
  },
};

const ja: Translations = {
  nav: {
    hotels: 'ホテル',
    attractions: '観光地',
    restaurants: 'レストラン',
    cities: '都市',
    favorites: 'お気に入り',
    profile: 'プロフィール',
    aiAssistant: 'AIアシスタント',
    signIn: 'ログイン',
    signUp: '新規登録',
    dashboard: 'ダッシュボード',
    signOut: 'ログアウト',
  },
  header: {
    subtitle: '世界水準の旅行プラットフォーム',
    piNetwork: 'Piネットワーク',
    piConnected: '接続済み',
    notifTitle: '通知',
    notifMarkAllRead: 'すべて既読にする',
    notifEmpty: '新しい通知はありません',
  },
  ticker: [
    '✈️ 本日の東京行き最安値：カイロから**$420**',
    '🏨 ドバイの**バージ・アル・アラブ**：今週35%オフ',
    '🌡️ モルディブの天気：**29°C ☀️**',
    '🛂 トルコは**90カ国**にビザ免除',
    '💰 バリ島7日間 **$1,200**から',
    '🌍 **Va Travel** は180カ国以上で利用可能',
  ],
  bottomNav: {
    home: 'ホーム',
    explore: '探索',
    plan: 'プラン',
    ai: 'AI',
    saved: '保存済み',
    me: 'マイページ',
  },
  hero: {
    tag: 'Pi搭載 · AI優先 · グローバル',
    heading1: '世界が',
    heading2: '待っています',
    heading3: '',
    subheading: '非凡な目的地を発見。Piで予約。AIが厳選した旅行体験。',
    searchPlaceholder: {
      hotels: 'ホテルを検索…',
      attractions: '観光地を検索…',
      restaurants: 'レストランを検索…',
      ai: 'AIに質問…',
    },
    search: '検索',
    stats: {
      countries: 'か国',
      properties: '件の宿泊施設',
      travelers: '人の旅行者',
      payments: 'Pi決済',
    },
  },
  features: {
    sectionTag: 'なぜVa Travelか',
    sectionTitle1: '旅行を',
    sectionTitle2: '再発明',
    items: [
      { title: 'AI厳選旅行', desc: 'Claude AIがあなたの好みを学び、パーソナライズされた提案を提供。' },
      { title: 'グローバルな展開', desc: '180か国以上、5万件以上の宿泊施設、数百万の体験が手の届く場所に。' },
      { title: 'Pi決済', desc: 'Pi Networkを使ってホテル、ツアー、レストランをシームレスに予約。' },
      { title: '認証済みリスト', desc: 'すべての物件と観光地は最高品質基準を確保するため手動でレビュー。' },
      { title: '即時予約', desc: 'リアルタイムの空き状況と数秒での予約確認。' },
      { title: 'コンシェルジュサポート', desc: '人間の専門家とAIによる24/7多言語サポート。' },
    ],
  },
  destinations: {
    sectionTag: '人気の目的地',
    sectionTitle1: 'どこへ',
    sectionTitle2: '行きますか？',
    viewAll: 'すべて見る',
  },
  howItWorks: {
    sectionTag: '使い方',
    sectionTitle1: '冒険への',
    sectionTitle2: '4つのステップ',
    steps: [
      { num: '01', title: 'アカウント作成', desc: 'Pi Walletで数秒で登録。クレジットカード不要。' },
      { num: '02', title: '発見', desc: 'AI厳選のホテル、レストラン、観光地を世界中で探索。' },
      { num: '03', title: 'Piで予約', desc: 'Pi Networkでシームレスに支払い — 世界で最もアクセスしやすい暗号通貨。' },
      { num: '04', title: '旅行して稼ぐ', desc: '旅行を楽しみ、予約やレビューでPiリワードを獲得。' },
    ],
    stats: {
      bookingTime: '60秒以内',
      bookingTimeLabel: '平均予約時間',
      hiddenFees: '0%',
      hiddenFeesLabel: '隠れた手数料',
      support: '24/7',
      supportLabel: 'サポート利用可能',
    },
  },
  piIntegration: {
    sectionTag: 'Pi Networkとの連携',
    sectionTitle: 'Piで支払う',
    subheading: 'Va TravelはPi Network決済とネイティブに統合された最初の高級旅行プラットフォームの一つです。',
    pillars: [
      { title: 'Piリワードを獲得', desc: 'プラットフォームでの予約、レビュー、紹介ごとにPiを獲得。' },
      { title: '安全な決済', desc: 'PiのブロックチェーンがすべてのトランザクションをTransparencyを確保。' },
      { title: 'グローバルな受け入れ', desc: '世界中の何千もの認証済み宿泊施設や体験でPiを使用。' },
      { title: '成長するエコシステム', desc: '4700万人以上のアクティブユーザーを持つ世界最大の暗号コミュニティに参加。' },
    ],
    steps: [
      'Pi WalletをVa Travelアカウントに接続。',
      '何千もの認証済みリストから閲覧・選択。',
      '予約を確認 — Piで即座に支払い。',
      '旅行し、リワードを獲得し、認証済みレビューを残す。',
    ],
    connectBtn: 'Pi Walletを接続',
    stats: [
      { suffix: 'M+', label: 'Piユーザー' },
      { suffix: '+', label: 'か国' },
      { suffix: '%', label: 'トランザクション手数料' },
      { suffix: '%', label: 'ブロックチェーン保護' },
    ],
  },
  footer: {
    description: 'Pi Networkに構築されたAI搭載グローバル旅行プラットフォーム。予約、探索、Piリワード獲得。',
    sections: { explore: '探索', account: 'アカウント', company: '会社', legal: '法律' },
    companyLinks: ['会社概要', 'ブログ', '採用情報', 'プレス', 'お問い合わせ'],
    legalLinks: ['プライバシー', '利用規約', 'クッキー', '信頼と安全', 'ヘルプセンター'],
    newsletter: {
      tag: '旅行アップデート',
      desc: '限定Piリワードと目的地ニュースを取得。',
      placeholder: 'あなたの@email.com',
      btn: '購読',
    },
    copyright: 'Va Travel. All rights reserved.',
    poweredBy: 'π Pi Network搭載',
    aiPowered: 'AI搭載',
  },
  profile: {
    title: 'プロフィール',
    menuBookings: 'マイ予約',
    menuPayments: '支払いとウォレット',
    menuSettings: '設定',
    menuSaved: '保存した場所',
    guestName: 'ゲスト旅行者',
    welcomeBack: 'おかえりなさい',
    signInPrompt: 'ログインしてすべての機能を利用',
    signOut: 'ログアウト',
    signInRegister: 'ログイン / 新規登録',
    loyalty: 'ロイヤルティ',
    goldMember: 'ゴールド会員',
    points: 'ポイント',
    earnPoints: '予約してポイントを貯めよう',
  },
  favorites: {
    emptyTitle: 'まだ保存した場所はありません',
    emptySub: 'ホーム画面の目的地で ❤️ をタップすると、ここに保存されます',
    emptyBtn: '目的地を探す',
    removeSaved: '保存済みから削除',
  },
  phase2: {
    packTitle: 'AI持ち物リスト',
    packSub: '目的地をAIに伝えると、パーソナライズされた持ち物リストが作成されます。',
    packDestPlaceholder: '目的地（例：バリ島）',
    days: '日間',
    packGenerate: '持ち物リストを作成',
    packGenerating: 'リストを作成しています…',
    packReadyTemplate: '✓ {dest}への{days}日間の旅行用リストが完成しました',
    packError: 'リストを作成できませんでした。もう一度お試しください。',
    packStyles: ['🏖️ ビーチ', '🏙️ 都市', '🏔️ 山岳', '💼 ビジネス'],
    cmpTitle: '目的地比較',
    cmpSub: '2つの目的地を並べて比較します。',
    cmpNow: '今すぐ比較',
    cmpAnalyzing: '両方の目的地を分析しています…',
    cmpWinnerTemplate: '🏆 価格面では{winner}の方がお得です。',
    cmpCriteria: '比較項目',
    cmpPrice: '💰 1泊料金',
    cmpWeather: '🌡️ 天気',
    cmpFood: '🍽️ 食事',
    cmpBeaches: '🏖️ ビーチ',
    cmpCulture: '🏛️ 文化',
    cmpSafety: '🛡️ 安全性',
    groupTitle: 'グループ旅行プランナー',
    groupSub: 'グループメンバーを追加し、費用を公平に分担します。',
    memberName: 'メンバー名',
    add: '追加',
    destination: '目的地',
    totalBudget: '総予算 $',
    planGroupTrip: 'グループ旅行を計画',
    groupPlanning: 'グループ旅行を計画しています…',
    costSplitTemplate: '✓ 費用分担：1人あたり${amount}。',
    perPerson: '1人あたり',
    defaultMembers: ['タロウ', 'ハナ'],
    calTitle: 'スマート料金カレンダー',
    calSub: 'カレンダーで最安値の日程を確認できます。',
    openCalendar: 'カレンダーを開く',
    cheap: '格安',
    mid: '普通',
    high: '高め',
    weekdayAbbrev: ['日','月','火','水','木','金','土'],
    monthNames: ['1月','2月','3月','4月','5月','6月','7月','8月','9月','10月','11月','12月'],
  },
  aiCards: {
    langName: 'Japanese',
    moodTitle: '感情AIコンシェルジュ',
    moodSub: '今の気分を教えてください — AIが最適な旅先を見つけます。',
    moodPlaceholder: '自由に気分を入力…',
    discover: '発見する',
    moodFinding: 'AIがぴったりの旅先を探しています…',
    moodError: 'サービスに接続できませんでした。もう一度お試しください。',
    visaTitle: 'スマートビザチェッカー',
    visaSub: 'どのパスポート・目的地でもビザ要件を即座に確認できます。',
    yourPassport: 'あなたのパスポート',
    destinationLabel: '目的地',
    checkVisa: 'ビザを確認',
    visaDisclaimer: 'AIによる推定情報のため最新でない場合があります — 渡航前に大使館でご確認ください。',
    visaChecking: 'ビザ要件を確認しています…',
    visaError: '現在サービスに接続できません。',
    priceTitle: 'AI価格予測',
    priceSub: 'AIによる予約アドバイス付きの30日間価格予測。',
    predict: '予測する',
    priceAnalyzing: 'AIが価格パターンを分析しています…',
    priceErrorTemplate: '最適な予約時期：{bestIdx}日後 — 最大{saving}%お得。',
    voiceTitle: '音声AI翻訳',
    voiceSub: '話す、または入力するとAIが即座に翻訳します。',
    speak: '話す',
    translatePlaceholder: 'または翻訳したいテキストを入力…',
    translateBtn: '翻訳する',
    translationPlaceholder: 'ここに翻訳が表示されます。',
    translating: '翻訳中…',
    translateError: '現在翻訳できません。',
    budgetTitle: 'AI予算プランナー',
    budgetSub: '予算を入力すると、AIが賢く配分します。',
    budgetPlaceholder: '予算（米ドル）',
    plan: 'プランする',
    enterBudgetPrompt: '予算を入力すると内訳が表示されます',
    budgetAnalyzing: '分析中…',
    budgetError: '現在サービスに接続できません。',
    carbonTitle: 'カーボンフットプリント トラッカー',
    carbonSub: '旅行の排出量を計算し、オフセットしましょう。',
    from: '出発地',
    to: '目的地',
    economy: 'エコノミー ✈️',
    business: 'ビジネス 🎩',
    firstClass: 'ファーストクラス 👑',
    calculate: '計算する',
    kgCO2: 'kg CO₂',
    trees: '本の木',
    offset: 'オフセット',
    enterTripPrompt: '旅行内容を入力するとフットプリントを計算します',
  },
  search: {
    overline: '検索',
    titlePlain: '検索',
    titleEm: '結果',
    placeholder: 'すべてを検索...',
    searchBtn: '検索',
    startTitle: '検索を開始',
    startSub: '上に目的地、ホテル名、観光スポットを入力してください。',
    resultsTemplate: '「{query}」の検索結果 {count} 件',
    noResultsTemplate: '「{query}」の検索結果はありません',
    nothingFoundTitle: '見つかりませんでした',
    nothingFoundSub: '別のキーワードで検索してください。',
    foundTemplate: '{count} 件',
    perNightUnit: '/ 泊',
    entryUnit: '入場料',
  },
  home: {
    badge: '本物のAI · 本物の予約 · Piで支払い',
    heroPart1: 'スマートに', heroPart1Em: true,
    heroPart2: '旅する。', heroPart2Em: false,
    heroPart3: '大胆に', heroPart3Em: true,
    heroPart4: '生きる。', heroPart4Em: false,
    subtitle: 'AIによるプランニング、リアルタイム価格、シームレスな予約体験——世界で最も完全な旅行プラットフォーム。',
    statDestinations: '目的地',
    statHotels: 'ホテル',
    statTravelers: '旅行者',
    statLanguages: '言語',
    tabHotels: 'ホテル',
    tabFlights: 'フライト',
    tabPackages: 'パッケージ',
    tabVisa: 'ビザ',
    soon: '近日公開',
    destinationLabel: '目的地',
    destinationPlaceholder: 'どちらへ行きますか？',
    datesLabel: '日程',
    selectDates: '日程を選択',
    guestsLabel: '人数',
    guestsValue: '大人2名 · 1室',
    searchBtn: 'AIで検索',
    flashDeals: 'フラッシュセール',
    exchangeRates: 'リアルタイム為替レート',
    popularDestinations: '人気の目的地',
    viewAll: 'すべて見る →',
    topHotels: '評価の高いホテル',
    travelerReviews: '旅行者のレビュー',
    more: 'もっと見る →',
    aiFeatures: '限定AI機能',
    phase2Features: 'フェーズ2機能',
    exclusiveToVa: 'Va Travel限定',
    priceDrop: '価格下落',
    freeCancel: '無料キャンセル',
    instantConfirm: '即時確認',
    bookNow: '予約する →',
    fromPrefix: '',
    perNight: '/泊',
    ticker: [
      '✈️ 本日の東京行き最安値：カイロから <strong>$420</strong>',
      '🏨 ドバイ<strong>バージ・アル・アラブ</strong>：今週35%オフ',
      '🌡️ モルディブの今：<strong>29°C ☀️</strong> — 旅行に最適な時期',
      '🛂 トルコは<strong>90カ国</strong>が到着ビザ免除',
      '💰 お得な情報：バリ島7日間 <strong>$1,200</strong>〜',
      '🌍 <strong>Va Travel</strong>が180以上の国で利用可能に',
    ],
    categories: ['🔥 人気', '🏖️ ビーチ', '🏔️ 山岳', '🏙️ 都市', '🌿 自然', '🎭 文化', '🍽️ グルメ'],
  },
  common: {
    bookNow: '今すぐ予約',
    viewAll: 'すべて見る',
    perNight: '/泊',
    perPerson: '1人あたり',
    freeEntry: '無料入場',
    loading: '読み込み中',
    notFound: '見つかりません',
    search: '検索',
    filters: 'フィルター',
    apply: '適用',
    reset: 'リセット',
    back: '戻る',
    share: '共有',
    save: '保存',
    close: '閉じる',
    next: '次へ',
    prev: '前へ',
    reviews: 'レビュー',
    writeReview: 'レビューを書く',
    featured: 'おすすめ',
    popular: '人気',
    comingSoon: '近日公開',
  },
  pages: {
    about: { title: 'Va Travelについて', subtitle: '私たちのストーリー' },
    hotels: { title: '完璧なホテルを見つける', subtitle: '探索', searchPlaceholder: 'ホテル、都市を検索...' },
    attractions: { title: '素晴らしい観光地', subtitle: '発見', searchPlaceholder: '観光地を検索...' },
    restaurants: { title: '素晴らしいレストランを発見', subtitle: 'グルメ', searchPlaceholder: 'レストラン、料理を検索...' },
    bookings: {
      title: '予約一覧',
      empty: 'まだ予約がありません',
      emptyDesc: '今後の旅行がここに表示されます。',
      overline: 'アカウント',
      titleEm: '予約一覧',
      emptyHint: '行き先を探して最初の予約をしてください。',
      exploreAttractions: '観光スポット',
      cancel: 'キャンセル',
      cancelling: 'キャンセル中…',
      requestRefund: '返金を申請',
      requesting: '申請中…',
      refundConfirm: 'この予約の返金を申請しますか？手動で処理されるため、数日かかる場合があります。',
      cancelError: 'この予約はキャンセルできなくなりました。',
      cancelFailed: 'キャンセルに失敗しました。',
    },
    dashboard: {
      title: 'ダッシュボード',
      greeting: 'ようこそ',
      overline: 'ダッシュボード',
      welcomeTemplate: 'ようこそ、{name}',
      loading: 'ダッシュボードを読み込み中',
      statBookings: '予約数',
      statReviews: '投稿したレビュー',
      statFavorites: '保存した場所',
      recentBookings: '最近の予約',
      quickActions: 'クイック操作',
      findHotels: 'ホテルを探す',
      myBookings: '予約一覧',
      emptyTitle: 'まだ予約がありません',
      emptyDesc: '旅先を探して最初の予約をしましょう。',
      testnetLink: 'A2Uテスト（テストネット）',
    },
    wallet: {
      title: 'マイウォレット',
      connect: 'Pi Walletを接続',
      connectDesc: 'Pi Walletを接続して残高を確認し、予約ごとにキャッシュバックを獲得。',
      noBrowser: 'Pi Browserが必要',
      overline: 'Piネットワーク',
      titleEm: 'ウォレット',
      piBrowserDesc: 'ウォレットにアクセスするにはPi BrowserでVa Travelを開いてください。',
      connecting: '接続中…',
      piUserLabel: 'Piネットワークユーザー',
      piAccount: 'Piネットワークアカウント',
      activePayment: '進行中の支払い',
      paymentHistory: '支払い履歴',
      noTransactions: '取引はありません',
      noTransactionsDesc: '最初の予約の後、Piでの支払いがここに表示されます。',
    },
  },
  account: {
    signInTitle: '続けるにはサインインしてください',
    signInDesc: 'このページにはご自身のアカウント（予約と保存した場所）が表示されます。サインインすればここに表示されます。',
    signInCta: 'サインイン',
    loadErrorTitle: 'このページを読み込めませんでした',
    loadErrorDesc: 'リクエストに失敗しました。変更は行われていません。しばらくしてからもう一度お試しください。',
    retry: '再試行',
    unknown: '—',
    exploreHotels: 'ホテルを探す',
    statusConfirmed: '確定',
    statusPending: '保留中',
    statusApproved: '承認済み',
    statusCompleted: '完了',
    statusCancelled: 'キャンセル済み',
    statusFailed: '失敗',
    statusRefundRequested: '返金申請中',
    typeHotel: 'ホテル',
    typeAttraction: '観光スポット',
    typeRestaurant: 'レストラン',
  },
};

const ru: Translations = {
  nav: {
    hotels: 'Отели',
    attractions: 'Достопримечательности',
    restaurants: 'Рестораны',
    cities: 'Города',
    favorites: 'Избранное',
    profile: 'Профиль',
    aiAssistant: 'ИИ-Ассистент',
    signIn: 'Войти',
    signUp: 'Регистрация',
    dashboard: 'Панель',
    signOut: 'Выйти',
  },
  header: {
    subtitle: 'Мировая платформа для путешествий',
    piNetwork: 'Сеть Pi',
    piConnected: 'Подключено',
    notifTitle: 'Уведомления',
    notifMarkAllRead: 'Отметить все как прочитанные',
    notifEmpty: 'Нет новых уведомлений',
  },
  ticker: [
    '✈️ Самый дешёвый рейс в Токио сегодня: **$420** из Каира',
    '🏨 **Burj Al Arab** Дубай: скидка 35% на этой неделе',
    '🌡️ Погода на Мальдивах: **29°C ☀️**',
    '🛂 Безвизовый въезд в Турцию для **90 стран**',
    '💰 Бали 7 дней от **$1 200**',
    '🌍 **Va Travel** уже доступен в 180+ странах',
  ],
  bottomNav: {
    home: 'Главная',
    explore: 'Исследовать',
    plan: 'План',
    ai: 'ИИ',
    saved: 'Избранное',
    me: 'Я',
  },
  hero: {
    tag: 'На Pi · ИИ Прежде всего · Глобально',
    heading1: 'Мир',
    heading2: 'Ждёт',
    heading3: 'Вас',
    subheading: 'Откройте для себя необыкновенные направления. Бронируйте с Pi. Путешествия, отобранные ИИ.',
    searchPlaceholder: {
      hotels: 'Поиск отелей…',
      attractions: 'Поиск достопримечательностей…',
      restaurants: 'Поиск ресторанов…',
      ai: 'Спросить ИИ…',
    },
    search: 'Поиск',
    stats: {
      countries: 'Стран',
      properties: 'Объектов',
      travelers: 'Путешественников',
      payments: 'Pi-Платежи',
    },
  },
  features: {
    sectionTag: 'Почему Va Travel',
    sectionTitle1: 'Путешествие',
    sectionTitle2: 'Переосмыслено',
    items: [
      { title: 'Путешествие с ИИ', desc: 'Персонализированные рекомендации Claude AI, изучающего ваши предпочтения.' },
      { title: 'Глобальный охват', desc: '180+ стран, 50 000+ объектов и миллионы впечатлений у вас под рукой.' },
      { title: 'Платежи Pi', desc: 'Бесперебойное бронирование отелей, туров и ресторанов с Pi Network.' },
      { title: 'Проверенные объявления', desc: 'Каждый объект проверяется вручную для обеспечения высочайших стандартов качества.' },
      { title: 'Мгновенное бронирование', desc: 'Доступность в реальном времени и подтверждённые бронирования за секунды.' },
      { title: 'Поддержка консьержа', desc: 'Круглосуточная многоязычная поддержка от экспертов и ИИ.' },
    ],
  },
  destinations: {
    sectionTag: 'Популярные направления',
    sectionTitle1: 'Куда Вы',
    sectionTitle2: 'Отправитесь?',
    viewAll: 'Посмотреть все',
  },
  howItWorks: {
    sectionTag: 'Как это работает',
    sectionTitle1: 'Четыре шага к',
    sectionTitle2: 'Приключению',
    steps: [
      { num: '01', title: 'Создайте аккаунт', desc: 'Зарегистрируйтесь с Pi Wallet за секунды. Кредитная карта не нужна.' },
      { num: '02', title: 'Откройте для себя', desc: 'Просматривайте отобранные ИИ отели, рестораны и достопримечательности.' },
      { num: '03', title: 'Бронируйте с Pi', desc: 'Платите с Pi Network — самой доступной криптовалютой в мире.' },
      { num: '04', title: 'Путешествуйте и зарабатывайте', desc: 'Наслаждайтесь поездкой и зарабатывайте Pi за каждое бронирование и отзыв.' },
    ],
    stats: {
      bookingTime: '< 60сек',
      bookingTimeLabel: 'Среднее время бронирования',
      hiddenFees: '0%',
      hiddenFeesLabel: 'Скрытых платежей',
      support: '24/7',
      supportLabel: 'Поддержка доступна',
    },
  },
  piIntegration: {
    sectionTag: 'Интеграция Pi Network',
    sectionTitle: 'Платите с Pi',
    subheading: 'Va Travel — одна из первых люксовых туристических платформ, нативно интегрированных с Pi Network.',
    pillars: [
      { title: 'Зарабатывайте Pi', desc: 'Получайте Pi за каждое бронирование, отзыв и реферала.' },
      { title: 'Безопасные платежи', desc: 'Блокчейн Pi обеспечивает прозрачность каждой транзакции.' },
      { title: 'Глобальное принятие', desc: 'Используйте Pi в тысячах проверенных объектов и впечатлений по всему миру.' },
      { title: 'Растущая экосистема', desc: 'Станьте частью крупнейшего крипто-сообщества с 47M+ активных пользователей.' },
    ],
    steps: [
      'Подключите Pi Wallet к вашему аккаунту Va Travel.',
      'Просматривайте и выбирайте из тысяч проверенных объявлений.',
      'Подтвердите бронирование — платите мгновенно с Pi.',
      'Путешествуйте, зарабатывайте награды и оставляйте проверенные отзывы.',
    ],
    connectBtn: 'Подключить Pi Wallet',
    stats: [
      { suffix: 'M+', label: 'Пользователей Pi' },
      { suffix: '+', label: 'Стран' },
      { suffix: '%', label: 'Комиссия транзакций' },
      { suffix: '%', label: 'Защита блокчейном' },
    ],
  },
  footer: {
    description: 'Глобальная туристическая платформа на базе ИИ, построенная на Pi Network.',
    sections: { explore: 'Исследовать', account: 'Аккаунт', company: 'Компания', legal: 'Правовая информация' },
    companyLinks: ['О нас', 'Блог', 'Карьера', 'Пресса', 'Контакты'],
    legalLinks: ['Конфиденциальность', 'Условия', 'Файлы cookie', 'Доверие и безопасность', 'Центр помощи'],
    newsletter: {
      tag: 'Обновления о путешествиях',
      desc: 'Получайте эксклюзивные Pi-награды и новости о направлениях.',
      placeholder: 'ваш@email.com',
      btn: 'Подписаться',
    },
    copyright: 'Va Travel. Все права защищены.',
    poweredBy: 'Работает на π Pi Network',
    aiPowered: 'На базе ИИ',
  },
  profile: {
    title: 'Профиль',
    menuBookings: 'Мои бронирования',
    menuPayments: 'Платежи и кошелёк',
    menuSettings: 'Настройки',
    menuSaved: 'Сохранённые места',
    guestName: 'Гость-путешественник',
    welcomeBack: 'С возвращением',
    signInPrompt: 'Войдите, чтобы разблокировать все функции',
    signOut: 'Выйти',
    signInRegister: 'Войти / Зарегистрироваться',
    loyalty: 'Программа лояльности',
    goldMember: 'Золотой участник',
    points: 'баллов',
    earnPoints: 'Забронируйте, чтобы начать копить баллы',
  },
  favorites: {
    emptyTitle: 'Пока нет сохранённых мест',
    emptySub: 'Нажмите ❤️ на любом направлении на главной странице, чтобы сохранить его здесь',
    emptyBtn: 'Исследовать направления',
    removeSaved: 'Удалить из сохранённых',
  },
  phase2: {
    packTitle: 'Список вещей от ИИ',
    packSub: 'Укажите направление ИИ — получите персональный список вещей.',
    packDestPlaceholder: 'Направление (напр. Бали)',
    days: 'дней',
    packGenerate: 'Создать список вещей',
    packGenerating: 'Формируем ваш список…',
    packReadyTemplate: '✓ Список готов для поездки на {days} дней в {dest}',
    packError: 'Не удалось создать список сейчас. Попробуйте ещё раз.',
    packStyles: ['🏖️ Пляж', '🏙️ Город', '🏔️ Горы', '💼 Бизнес'],
    cmpTitle: 'Сравнение направлений',
    cmpSub: 'Сравните два направления бок о бок.',
    cmpNow: 'Сравнить сейчас',
    cmpAnalyzing: 'Анализируем оба направления…',
    cmpWinnerTemplate: '🏆 {winner} предлагает лучшее соотношение цена/качество.',
    cmpCriteria: 'Критерий',
    cmpPrice: '💰 Цена/ночь',
    cmpWeather: '🌡️ Погода',
    cmpFood: '🍽️ Кухня',
    cmpBeaches: '🏖️ Пляжи',
    cmpCulture: '🏛️ Культура',
    cmpSafety: '🛡️ Безопасность',
    groupTitle: 'Планировщик групповых поездок',
    groupSub: 'Добавьте участников группы — справедливо разделите расходы.',
    memberName: 'Имя участника',
    add: 'Добавить',
    destination: 'Направление',
    totalBudget: 'Общий бюджет $',
    planGroupTrip: 'Спланировать групповую поездку',
    groupPlanning: 'Планируем вашу групповую поездку…',
    costSplitTemplate: '✓ Разделение расходов: ${amount}/чел.',
    perPerson: 'На человека',
    defaultMembers: ['Иван', 'Мария'],
    calTitle: 'Умный календарь цен',
    calSub: 'Узнайте самые дешёвые даты в календаре.',
    openCalendar: 'Открыть календарь',
    cheap: 'Дёшево',
    mid: 'Средне',
    high: 'Дорого',
    weekdayAbbrev: ['Вс','Пн','Вт','Ср','Чт','Пт','Сб'],
    monthNames: ['Янв','Фев','Мар','Апр','Май','Июн','Июл','Авг','Сен','Окт','Ноя','Дек'],
  },
  aiCards: {
    langName: 'Russian',
    moodTitle: 'Эмоциональный ИИ-консьерж',
    moodSub: 'Расскажите, что вы чувствуете — ИИ найдёт идеальное направление.',
    moodPlaceholder: 'Или опишите своё настроение свободно…',
    discover: 'Найти',
    moodFinding: 'ИИ ищет ваше идеальное направление…',
    moodError: 'Не удалось связаться с сервисом. Попробуйте ещё раз.',
    visaTitle: 'Умная проверка виз',
    visaSub: 'Мгновенно узнайте визовые требования для любого паспорта и направления.',
    yourPassport: 'Ваш паспорт',
    destinationLabel: 'Направление',
    checkVisa: 'Проверить визу',
    visaDisclaimer: 'Оценка ИИ может быть неактуальной — уточните в посольстве перед поездкой.',
    visaChecking: 'Проверка визовых требований…',
    visaError: 'Не удалось связаться с сервисом.',
    priceTitle: 'ИИ-прогноз цен',
    priceSub: '30-дневный прогноз цен с советом по бронированию от ИИ.',
    predict: 'Прогноз',
    priceAnalyzing: 'ИИ анализирует динамику цен…',
    priceErrorTemplate: 'Лучшее время для бронирования: день {bestIdx} — экономия до {saving}%.',
    voiceTitle: 'Голосовой ИИ-перевод',
    voiceSub: 'Говорите или печатайте — ИИ переводит мгновенно.',
    speak: 'Говорить',
    translatePlaceholder: 'Или введите текст для перевода…',
    translateBtn: 'Перевести',
    translationPlaceholder: 'Перевод появится здесь.',
    translating: 'Перевод…',
    translateError: 'Перевод сейчас недоступен.',
    budgetTitle: 'ИИ-планировщик бюджета',
    budgetSub: 'Укажите бюджет — ИИ разумно его распределит.',
    budgetPlaceholder: 'Ваш бюджет в USD',
    plan: 'Спланировать',
    enterBudgetPrompt: 'Укажите бюджет, чтобы увидеть распределение',
    budgetAnalyzing: 'Анализ…',
    budgetError: 'Не удалось связаться с сервисом.',
    carbonTitle: 'Трекер углеродного следа',
    carbonSub: 'Рассчитайте выбросы вашей поездки и компенсируйте их.',
    from: 'Откуда',
    to: 'Куда',
    economy: 'Эконом ✈️',
    business: 'Бизнес 🎩',
    firstClass: 'Первый класс 👑',
    calculate: 'Рассчитать',
    kgCO2: 'кг CO₂',
    trees: 'Деревьев',
    offset: 'Компенсация',
    enterTripPrompt: 'Укажите поездку, чтобы рассчитать её след',
  },
  search: {
    overline: 'Поиск',
    titlePlain: 'Результаты',
    titleEm: 'поиска',
    placeholder: 'Искать что угодно...',
    searchBtn: 'Найти',
    startTitle: 'Начните поиск',
    startSub: 'Введите направление, название отеля или достопримечательность выше.',
    resultsTemplate: '{count} результатов по запросу «{query}»',
    noResultsTemplate: 'Нет результатов по запросу «{query}»',
    nothingFoundTitle: 'Ничего не найдено',
    nothingFoundSub: 'Попробуйте другой поисковый запрос.',
    foundTemplate: 'найдено: {count}',
    perNightUnit: '/ НОЧЬ',
    entryUnit: 'ВХОД',
  },
  home: {
    badge: 'Настоящий ИИ · Реальные бронирования · Оплата в Pi',
    heroPart1: 'Путешествуй', heroPart1Em: true,
    heroPart2: 'Умнее.', heroPart2Em: false,
    heroPart3: 'Живи', heroPart3Em: true,
    heroPart4: 'Смелее.', heroPart4Em: false,
    subtitle: 'Планирование на базе ИИ, цены в реальном времени, комплексное бронирование от начала до конца — самая полная в мире платформа путешествий.',
    statDestinations: 'Направлений',
    statHotels: 'Отелей',
    statTravelers: 'Путешественников',
    statLanguages: 'Языков',
    tabHotels: 'Отели',
    tabFlights: 'Рейсы',
    tabPackages: 'Пакеты',
    tabVisa: 'Виза',
    soon: 'Скоро',
    destinationLabel: 'Направление',
    destinationPlaceholder: 'Куда поедем?',
    datesLabel: 'Даты',
    selectDates: 'Выбрать даты',
    guestsLabel: 'Гости',
    guestsValue: '2 взрослых · 1 номер',
    searchBtn: 'Поиск с ИИ',
    flashDeals: 'Горящие предложения',
    exchangeRates: 'Курсы валют в реальном времени',
    popularDestinations: 'Популярные направления',
    viewAll: 'Смотреть все →',
    topHotels: 'Лучшие отели по рейтингу',
    travelerReviews: 'Отзывы путешественников',
    more: 'Ещё →',
    aiFeatures: 'Эксклюзивные функции ИИ',
    phase2Features: 'Функции 2-й фазы',
    exclusiveToVa: 'Эксклюзивно в Va Travel',
    priceDrop: 'Снижение цены',
    freeCancel: 'Бесплатная отмена',
    instantConfirm: 'Мгновенное подтверждение',
    bookNow: 'Забронировать →',
    fromPrefix: 'От ',
    perNight: '/ночь',
    ticker: [
      '✈️ Самый дешёвый рейс в Токио сегодня: <strong>$420</strong> из Каира',
      '🏨 <strong>Бурдж-эль-Араб</strong> Дубай: скидка 35% на этой неделе',
      '🌡️ Мальдивы сейчас: <strong>29°C ☀️</strong> — идеальное время для поездки',
      '🛂 Турция без визы для <strong>90 стран</strong> по прилёту',
      '💰 Лучшее предложение: Бали 7 дней от <strong>$1,200</strong>',
      '🌍 <strong>Va Travel</strong> теперь доступен в 180+ странах',
    ],
    categories: ['🔥 В тренде', '🏖️ Пляжи', '🏔️ Горы', '🏙️ Города', '🌿 Природа', '🎭 Культура', '🍽️ Кухня'],
  },
  common: {
    bookNow: 'Забронировать',
    viewAll: 'Посмотреть все',
    perNight: '/ночь',
    perPerson: 'На человека',
    freeEntry: 'Бесплатный вход',
    loading: 'Загрузка',
    notFound: 'Не найдено',
    search: 'Поиск',
    filters: 'Фильтры',
    apply: 'Применить',
    reset: 'Сбросить',
    back: 'Назад',
    share: 'Поделиться',
    save: 'Сохранить',
    close: 'Закрыть',
    next: 'Далее',
    prev: 'Назад',
    reviews: 'Отзывы',
    writeReview: 'Написать отзыв',
    featured: 'Рекомендуем',
    popular: 'Популярное',
    comingSoon: 'Скоро',
  },
  pages: {
    about: { title: 'О Va Travel', subtitle: 'Наша история' },
    hotels: { title: 'Найдите идеальный отель', subtitle: 'Исследовать', searchPlaceholder: 'Поиск отелей, городов...' },
    attractions: { title: 'Удивительные достопримечательности', subtitle: 'Открыть', searchPlaceholder: 'Поиск достопримечательностей...' },
    restaurants: { title: 'Откройте для себя рестораны', subtitle: 'Гастрономия', searchPlaceholder: 'Поиск ресторанов, кухни...' },
    bookings: {
      title: 'Мои бронирования',
      empty: 'Бронирований пока нет',
      emptyDesc: 'Ваши предстоящие поездки появятся здесь.',
      overline: 'Аккаунт',
      titleEm: 'бронирования',
      emptyHint: 'Начните изучать направления и сделайте первое бронирование.',
      exploreAttractions: 'Достопримечательности',
      cancel: 'Отменить',
      cancelling: 'Отмена…',
      requestRefund: 'Запросить возврат',
      requesting: 'Отправка запроса…',
      refundConfirm: 'Запросить возврат по этому бронированию? Он обрабатывается вручную и может занять несколько дней.',
      cancelError: 'Это бронирование больше нельзя отменить.',
      cancelFailed: 'Не удалось отменить бронирование.',
    },
    dashboard: {
      title: 'Панель управления',
      greeting: 'Добро пожаловать',
      overline: 'Панель управления',
      welcomeTemplate: 'Добро пожаловать, {name}',
      loading: 'Загрузка панели',
      statBookings: 'Всего бронирований',
      statReviews: 'Написано отзывов',
      statFavorites: 'Сохранённые места',
      recentBookings: 'Последние бронирования',
      quickActions: 'Быстрые действия',
      findHotels: 'Найти отели',
      myBookings: 'Мои бронирования',
      emptyTitle: 'Бронирований пока нет',
      emptyDesc: 'Начните исследовать и забронируйте первую поездку.',
      testnetLink: 'Тест A2U (тестовая сеть)',
    },
    wallet: {
      title: 'Мой кошелёк',
      connect: 'Подключить Pi Wallet',
      connectDesc: 'Подключите кошелёк Pi для просмотра баланса и получения кэшбэка.',
      noBrowser: 'Требуется Pi Browser',
      overline: 'Сеть Pi',
      titleEm: 'кошелёк',
      piBrowserDesc: 'Откройте Va Travel в Pi Browser, чтобы получить доступ к кошельку.',
      connecting: 'Подключение…',
      piUserLabel: 'Пользователь сети Pi',
      piAccount: 'Аккаунт сети Pi',
      activePayment: 'Активный платёж',
      paymentHistory: 'История платежей',
      noTransactions: 'Нет транзакций',
      noTransactionsDesc: 'Ваши платежи в Pi появятся здесь после первого бронирования.',
    },
  },
  account: {
    signInTitle: 'Войдите, чтобы продолжить',
    signInDesc: 'Эта страница показывает ваш аккаунт: ваши бронирования и сохранённые места. Войдите, и всё будет здесь.',
    signInCta: 'Войти',
    loadErrorTitle: 'Страница не загрузилась',
    loadErrorDesc: 'Запрос не удался. Ничего не изменено. Попробуйте ещё раз через минуту.',
    retry: 'Повторить',
    unknown: '—',
    exploreHotels: 'Смотреть отели',
    statusConfirmed: 'Подтверждено',
    statusPending: 'Ожидает',
    statusApproved: 'Одобрено',
    statusCompleted: 'Завершено',
    statusCancelled: 'Отменено',
    statusFailed: 'Ошибка',
    statusRefundRequested: 'Запрошен возврат',
    typeHotel: 'Отель',
    typeAttraction: 'Достопримечательность',
    typeRestaurant: 'Ресторан',
  },
};

export const translations: Record<Locale, Translations> = { en, ar, fr, es, de, zh, ja, ru };

export function useTranslations(locale: string): Translations {
  return translations[(locale as Locale)] || translations.en;
}

export function t(locale: string): Translations {
  return translations[(locale as Locale)] || translations.en;
  }
