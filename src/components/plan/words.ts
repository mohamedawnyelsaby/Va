// src/components/plan/words.ts
// The planner's copy, in English and Arabic, next to the code that uses it —
// the same pattern the AI page and the home page use for their own copy.
//
// Nothing here promises a booking, a price or an outcome. Where the app does
// not know something, the sentence says so.

import { DEFAULT_CHECK } from '@/lib/plan/schema';

export interface PlanWords {
  overline: string;
  formTitle: string;
  formSub: string;
  destination: string;
  destinationPlaceholder: string;
  dates: string;
  startDate: string;
  endDate: string;
  /** Shown while either date is still empty, instead of a day count. */
  pickDates: string;
  dayCount: (n: number) => string;
  travellers: string;
  budget: string;
  budgetPlaceholder: string;
  unit: string;
  pace: string;
  paceRelaxed: string;
  paceBalanced: string;
  pacePacked: string;
  interests: string;
  interestNames: Record<string, string>;
  build: string;
  building: string;
  buildingHint: string;
  formNote: string;
  yourTrips: string;
  emptyList: string;
  newTrip: string;
  cancel: string;
  notConfigured: string;
  copyBrief: string;
  copied: string;
  timeout: string;
  slow: string;
  malformed: string;
  rateLimited: string;
  budgetSpent: string;
  invalidBrief: string;
  /** Shown when the dates span more than the one shared cap, MAX_TRIP_DAYS. */
  tripTooLong: (max: number) => string;
  retry: string;
  removedNotice: (n: number) => string;
  notSaved: string;
  signInToKeep: string;
  signIn: string;
  /** Shown when the route refuses because nobody is signed in. */
  signInRequired: string;
  estimated: string;
  ofBudget: string;
  overBudget: string;
  checks: string;
  defaultCheck: string;
  planNote: string;
  priceLevels: Record<'free' | 'low' | 'medium' | 'high', string>;
  people: (n: number) => string;
  day: string;
  morning: string;
  afternoon: string;
  evening: string;
  addToDay: string;
  addPlaceholder: string;
  add: string;
  regenerateDay: string;
  remove: string;
  replace: string;
  replacePlaceholder: string;
  moveTo: string;
  move: string;
  time: string;
  setTime: string;
  editFailed: string;
  duplicateItem: (title: string) => string;
  dayFull: string;
  dayFullHint: string;
  saved: string;
  saving: string;
  share: string;
  sharing: string;
  shareOn: string;
  shareOff: string;
  copyLink: string;
  /** What the read-only share field is called, for a screen reader. */
  shareLinkLabel: string;
  backToTrips: string;
  deleteTrip: string;
  confirmDelete: string;
  planYourOwn: string;
  madeWith: string;
  notFoundTitle: string;
  notFoundBody: string;
  loading: string;
  nothingPlanned: string;
  minute: string;
  busy: string;
  listFailed: string;
  addFailed: string;
}

const en: PlanWords = {
  overline: 'Plan a trip',
  formTitle: 'Where to, and when?',
  formSub: 'Tell Logy the trip. It builds a day-by-day plan you can keep, edit and share.',
  destination: 'Destination',
  destinationPlaceholder: 'Istanbul, Türkiye',
  dates: 'Dates',
  startDate: 'Start',
  endDate: 'End',
  pickDates: 'Pick your dates to build the plan.',
  dayCount: (n) => (n === 1 ? '1 day' : `${n} days`),
  travellers: 'Travellers',
  budget: 'Budget',
  budgetPlaceholder: '900',
  unit: 'Unit',
  pace: 'Pace',
  paceRelaxed: 'Relaxed',
  paceBalanced: 'Balanced',
  pacePacked: 'Packed',
  interests: 'Interests',
  interestNames: {
    food: 'Food',
    history: 'History',
    art: 'Art',
    nature: 'Nature',
    nightlife: 'Nightlife',
    shopping: 'Shopping',
    family: 'Family',
    religious: 'Religious sites',
  },
  build: 'Build my plan',
  building: 'Building your plan',
  buildingHint: 'This usually takes about 20 seconds. You can leave this screen open.',
  formNote: 'Logy plans from what it knows. Price levels are rough, and nothing is booked.',
  yourTrips: 'Your trips',
  emptyList: 'Nothing saved yet. Your first plan will appear here.',
  newTrip: 'New trip',
  cancel: 'Cancel',
  notConfigured:
    'The planner is not configured on this deployment. Write your brief and copy it, and paste it back when it is on.',
  copyBrief: 'Copy my brief',
  copied: 'Copied',
  timeout: 'We stopped waiting. Your brief is kept on this screen. Try again.',
  slow: 'Still working. This usually takes about 20 seconds.',
  malformed:
    'The planner sent back something we could not read, so nothing was saved. Try again, or change one detail.',
  rateLimited: 'You have built 5 plans today. The next one unlocks at',
  budgetSpent: 'The app has used its AI budget for today. It resets at',
  invalidBrief: 'Check the dates and the destination, then try again.',
  tripTooLong: (max) => `Trips can be up to ${max} days. Shorten the trip or split it into two plans.`,
  retry: 'Try again',
  removedNotice: (n) =>
    n === 1
      ? 'We removed 1 item the planner put outside your dates.'
      : `We removed ${n} items the planner put outside your dates.`,
  notSaved: 'This plan is not saved. Sign in to keep it.',
  signInToKeep: 'Keep this plan',
  signIn: 'Sign in',
  signInRequired: 'Sign in with Pi to build a plan.',
  estimated: 'Estimated',
  ofBudget: 'of',
  overBudget: 'Over your budget by',
  checks: 'Before you go',
  defaultCheck: 'Opening hours and ticket prices: confirm with the venue before you go.',
  planNote: 'Price levels are rough guesses. Nothing here is booked.',
  priceLevels: { free: 'Free', low: 'Low cost', medium: 'Mid-range', high: 'Expensive' },
  people: (n) => (n === 1 ? '1 traveller' : `${n} travellers`),
  day: 'Day',
  morning: 'Morning',
  afternoon: 'Afternoon',
  evening: 'Evening',
  addToDay: '+ Add to this day',
  addPlaceholder: 'Something to add?',
  add: 'Add',
  regenerateDay: 'Plan this day again',
  remove: 'Remove',
  replace: 'Replace',
  replacePlaceholder: 'What instead? Optional',
  moveTo: 'Move to',
  move: 'Move',
  time: 'Time',
  setTime: 'Set',
  editFailed: 'That change did not go through. Nothing was changed.',
  duplicateItem: (title) => `That day already has ${title}.`,
  dayFull: 'This day is full.',
  dayFullHint: 'Remove one if you want to slow down.',
  saved: 'Saved',
  saving: 'Saving',
  share: 'Share',
  sharing: 'Sharing is on',
  shareOn: 'Anyone with the link can read this plan.',
  shareOff: 'Only you can see this plan.',
  copyLink: 'Copy link',
  shareLinkLabel: 'Share link',
  backToTrips: 'All trips',
  deleteTrip: 'Delete this trip',
  confirmDelete: 'Delete this trip? It leaves your list. Nothing else changes.',
  planYourOwn: 'Plan your own trip',
  madeWith: 'Made with Va',
  notFoundTitle: 'This plan is not here',
  notFoundBody: 'The link may have been turned off, or the trip was deleted.',
  loading: 'Loading',
  nothingPlanned: 'Nothing planned for this day yet.',
  minute: 'min',
  busy: 'The planner is busy right now. Your brief is kept. Try again in a minute.',
  listFailed: 'Your trips did not load. Nothing was lost.',
  addFailed: 'Could not add that. Try again.',
};

const ar: PlanWords = {
  overline: 'خطّط رحلة',
  formTitle: 'إلى أين، ومتى؟',
  formSub: 'قل لـ لوجي تفاصيل الرحلة، وهي تبني لك خطة يوم بيوم تحفظها وتعدّلها وتشاركها.',
  destination: 'الوجهة',
  destinationPlaceholder: 'إسطنبول، تركيا',
  dates: 'التواريخ',
  startDate: 'من',
  endDate: 'إلى',
  pickDates: 'اختر تواريخ رحلتك لبناء الخطة.',
  dayCount: (n) => (n === 1 ? 'يوم واحد' : n === 2 ? 'يومان' : n <= 10 ? `${n} أيام` : `${n} يوماً`),
  travellers: 'المسافرون',
  budget: 'الميزانية',
  budgetPlaceholder: '900',
  unit: 'العملة',
  pace: 'الوتيرة',
  paceRelaxed: 'هادئة',
  paceBalanced: 'متوازنة',
  pacePacked: 'مزدحمة',
  interests: 'الاهتمامات',
  interestNames: {
    food: 'طعام',
    history: 'تاريخ',
    art: 'فن',
    nature: 'طبيعة',
    nightlife: 'سهر',
    shopping: 'تسوّق',
    family: 'عائلة',
    religious: 'أماكن دينية',
  },
  build: 'ابنِ خطتي',
  building: 'نبني خطتك',
  buildingHint: 'عادةً يستغرق هذا نحو 20 ثانية. يمكنك ترك الشاشة مفتوحة.',
  formNote: 'لوجي تخطّط من معرفتها. مستويات الأسعار تقديرية، ولا شيء محجوز هنا.',
  yourTrips: 'رحلاتك',
  emptyList: 'لا شيء محفوظ بعد. أول خطة لك ستظهر هنا.',
  newTrip: 'رحلة جديدة',
  cancel: 'إلغاء',
  notConfigured:
    'المخطّط غير مهيّأ على هذا النشر. اكتب تفاصيل رحلتك وانسخها، وألصقها هنا عندما يعمل.',
  copyBrief: 'انسخ التفاصيل',
  copied: 'تم النسخ',
  timeout: 'توقفنا عن الانتظار. تفاصيل رحلتك محفوظة على هذه الشاشة. جرّب مرة أخرى.',
  slow: 'لا نزال نعمل. عادةً يستغرق هذا نحو 20 ثانية.',
  malformed: 'أعاد المخطّط شيئاً لم نستطع قراءته، فلم يُحفظ شيء. جرّب مرة أخرى أو غيّر تفصيلاً واحداً.',
  rateLimited: 'بنيت 5 خطط اليوم. الخطة التالية تُفتح في',
  budgetSpent: 'استهلك التطبيق ميزانية الذكاء الاصطناعي لهذا اليوم. تتجدد في',
  invalidBrief: 'راجع التواريخ والوجهة، ثم جرّب مرة أخرى.',
  tripTooLong: (max) => `الحد الأقصى للرحلة ${max} يومًا. قلّل المدة أو قسّم الرحلة إلى خطتين.`,
  retry: 'حاول مجدداً',
  removedNotice: (n) =>
    n === 1
      ? 'أزلنا عنصراً واحداً وضعه المخطّط خارج تواريخك.'
      : `أزلنا ${n} عناصر وضعها المخطّط خارج تواريخك.`,
  notSaved: 'هذه الخطة غير محفوظة. سجّل الدخول للاحتفاظ بها.',
  signInToKeep: 'احتفظ بهذه الخطة',
  signIn: 'تسجيل الدخول',
  signInRequired: 'سجّل الدخول عبر Pi لبناء خطة.',
  estimated: 'التقدير',
  ofBudget: 'من',
  overBudget: 'تجاوزت ميزانيتك بـ',
  checks: 'قبل أن تذهب',
  defaultCheck: 'ساعات العمل وأسعار التذاكر: تأكّد من المكان قبل أن تذهب.',
  planNote: 'مستويات الأسعار تقديرية. لا شيء محجوز هنا.',
  priceLevels: { free: 'مجاني', low: 'رخيص', medium: 'متوسط', high: 'غالي' },
  people: (n) => (n === 1 ? 'مسافر واحد' : n === 2 ? 'مسافران' : n <= 10 ? `${n} مسافرين` : `${n} مسافراً`),
  day: 'اليوم',
  morning: 'صباحاً',
  afternoon: 'بعد الظهر',
  evening: 'مساءً',
  addToDay: '+ أضف إلى هذا اليوم',
  addPlaceholder: 'شيء تريد إضافته؟',
  add: 'أضف',
  regenerateDay: 'أعد تخطيط هذا اليوم',
  remove: 'احذف',
  replace: 'استبدل',
  replacePlaceholder: 'ماذا بدلاً منه؟ اختياري',
  moveTo: 'انقل إلى',
  move: 'انقل',
  time: 'الوقت',
  setTime: 'اضبط',
  editFailed: 'لم يتم هذا التغيير. لم يتغيّر شيء.',
  duplicateItem: (title) => `هذا اليوم فيه ${title} بالفعل.`,
  dayFull: 'هذا اليوم ممتلئ.',
  dayFullHint: 'احذف عنصراً إذا أردت وتيرة أهدأ.',
  saved: 'محفوظة',
  saving: 'جارٍ الحفظ',
  share: 'مشاركة',
  sharing: 'المشاركة مفعّلة',
  shareOn: 'أي شخص لديه الرابط يمكنه قراءة هذه الخطة.',
  shareOff: 'أنت فقط ترى هذه الخطة.',
  copyLink: 'انسخ الرابط',
  shareLinkLabel: 'رابط المشاركة',
  backToTrips: 'كل الرحلات',
  deleteTrip: 'احذف هذه الرحلة',
  confirmDelete: 'تحذف هذه الرحلة؟ ستخرج من قائمتك، ولا يتغيّر شيء آخر.',
  planYourOwn: 'خطّط رحلتك',
  madeWith: 'صُنعت بـ Va',
  notFoundTitle: 'هذه الخطة غير موجودة',
  notFoundBody: 'قد تكون المشاركة أُوقفت أو حُذفت الرحلة.',
  loading: 'جارٍ التحميل',
  nothingPlanned: 'لا شيء مخطط لهذا اليوم بعد.',
  minute: 'دقيقة',
  busy: 'المخطّط مشغول الآن. تفاصيل رحلتك محفوظة. جرّب بعد دقيقة.',
  listFailed: 'تعذّر تحميل رحلاتك. لم يُفقد شيء.',
  addFailed: 'تعذّرت الإضافة. جرّب مرة أخرى.',
};

export const PLAN_WORDS: Record<'en' | 'ar', PlanWords> = { en, ar };

/**
 * The check line the planner adds itself when the model sends none is stored in
 * the plan in English, because that is the sentence the generator wrote. On a
 * page in another language it is shown in that language instead.
 */
export function checkText(check: string, words: PlanWords): string {
  return check === DEFAULT_CHECK ? words.defaultCheck : check;
}

export function planWords(locale: string): PlanWords {
  return locale === 'ar' ? PLAN_WORDS.ar : PLAN_WORDS.en;
}

export const isArabic = (locale: string): boolean => locale === 'ar';
