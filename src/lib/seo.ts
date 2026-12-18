// src/lib/seo.ts
// One page's <title>, description, canonical, hreflang alternates and Open
// Graph block.
//
// Every page used to inherit the single title and description that
// src/app/[locale]/layout.tsx sets, and none of them carried a canonical, an
// hreflang alternate or an og block. A page now names itself here instead.
//
// URLs are written relative on purpose: the layout already sets metadataBase
// from NEXTAUTH_URL (falling back to the preview domain), so the absolute URL a
// crawler sees follows the domain the page was actually served from, which
// differs between the Testnet and Mainnet deployments.

import type { Metadata } from 'next';
import { SUPPORTED_LOCALES } from '@/lib/i18n/locales';

export interface PageSeo {
  title: string;
  description: string;
}

export type SeoPage =
  | 'hotels'
  | 'cities'
  | 'search'
  | 'about'
  | 'contact'
  | 'privacy'
  | 'terms'
  | 'cookies'
  | 'help'
  | 'safety'
  | 'trust'
  | 'blog'
  | 'careers'
  | 'press';

// Titles are short because the layout's template appends ' | Va Travel'.
// Descriptions say what the page is for and claim nothing the app does not do
// today: hotel bookings are closed (src/lib/features.ts), so the copy that
// mentions them says so.
const COPY: Record<SeoPage, { en: PageSeo; ar: PageSeo }> = {
  hotels: {
    en: { title: 'Hotels', description: 'Browse hotels on Va Travel. Hotel bookings are not open yet.' },
    ar: { title: 'الفنادق', description: 'تصفّح الفنادق على Va Travel. حجوزات الفنادق غير متاحة بعد.' },
  },
  cities: {
    en: { title: 'Destinations', description: 'The destinations Va Travel lists, and the hotels available in each one.' },
    ar: { title: 'الوجهات', description: 'الوجهات التي يعرضها Va Travel، والفنادق المتاحة في كل منها.' },
  },
  search: {
    en: { title: 'Search', description: 'Search Va Travel for hotels, cities, attractions and restaurants.' },
    ar: { title: 'البحث', description: 'ابحث في Va Travel عن الفنادق والمدن والمعالم والمطاعم.' },
  },
  about: {
    en: { title: 'About Va Travel', description: 'What Va Travel is, who builds it, and what it does today.' },
    ar: { title: 'عن Va Travel', description: 'ما هو Va Travel، ومن يبنيه، وما يقدّمه اليوم.' },
  },
  contact: {
    en: { title: 'Contact Us', description: 'How to reach the Va Travel team.' },
    ar: { title: 'اتصل بنا', description: 'كيف تتواصل مع فريق Va Travel.' },
  },
  privacy: {
    en: { title: 'Privacy Policy', description: 'What Va Travel collects, why it collects it, and how to have it removed.' },
    ar: { title: 'سياسة الخصوصية', description: 'ما تجمعه Va Travel من بيانات، ولماذا، وكيف تطلب حذفها.' },
  },
  terms: {
    en: { title: 'Terms of Service', description: 'The terms that apply when you use Va Travel.' },
    ar: { title: 'شروط الخدمة', description: 'الشروط التي تنطبق عند استخدامك Va Travel.' },
  },
  cookies: {
    en: { title: 'Cookie Policy', description: 'The cookies and browser storage Va Travel uses, and what each one does.' },
    ar: { title: 'سياسة ملفات تعريف الارتباط', description: 'ملفات تعريف الارتباط والتخزين المحلي التي تستخدمها Va Travel ووظيفة كل منها.' },
  },
  help: {
    en: { title: 'Help Center', description: 'Answers to the questions Va Travel is asked most, and how to get in touch.' },
    ar: { title: 'مركز المساعدة', description: 'إجابات عن الأسئلة الأكثر تكراراً، وكيف تتواصل معنا.' },
  },
  safety: {
    en: { title: 'Safety at Va Travel', description: 'What Va Travel does to keep your account and your payments safe.' },
    ar: { title: 'الأمان في Va Travel', description: 'ما تفعله Va Travel للحفاظ على أمان حسابك ومدفوعاتك.' },
  },
  trust: {
    en: { title: 'Trust & Safety', description: 'How Va Travel handles your data and your payments.' },
    ar: { title: 'الثقة والأمان', description: 'كيف تتعامل Va Travel مع بياناتك ومدفوعاتك.' },
  },
  blog: {
    en: { title: 'Blog', description: 'Notes and updates from Va Travel.' },
    ar: { title: 'المدونة', description: 'ملاحظات وتحديثات من Va Travel.' },
  },
  careers: {
    en: { title: 'Careers', description: 'Open roles at Va Travel.' },
    ar: { title: 'الوظائف', description: 'الوظائف المتاحة في Va Travel.' },
  },
  press: {
    en: { title: 'Press', description: 'Press information and contacts for Va Travel.' },
    ar: { title: 'الصحافة', description: 'معلومات الصحافة ووسائل التواصل لـ Va Travel.' },
  },
};

export function pageSeo(page: SeoPage, locale: string): PageSeo {
  return locale === 'ar' ? COPY[page].ar : COPY[page].en;
}

/**
 * Metadata for one page. `path` is the part after the locale, e.g. '/hotels'.
 */
export function pageMetadata({ locale, path, page }: { locale: string; path: string; page: SeoPage }): Metadata {
  const { title, description } = pageSeo(page, locale);

  const languages: Record<string, string> = {};
  for (const l of SUPPORTED_LOCALES) {languages[l] = `/${l}${path}`;}
  languages['x-default'] = `/${SUPPORTED_LOCALES[0]}${path}`;

  return {
    title,
    description,
    alternates: {
      canonical: `/${locale}${path}`,
      languages,
    },
    openGraph: {
      title,
      description,
      url: `/${locale}${path}`,
      siteName: 'Va Travel',
      locale: locale === 'ar' ? 'ar_EG' : 'en_US',
      type: 'website',
    },
  };
}
