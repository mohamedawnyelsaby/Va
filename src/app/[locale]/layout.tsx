// PATH: src/app/[locale]/layout.tsx
//
// This is the document shell: it renders <html> and <body>. It lives inside the
// [locale] segment on purpose — that is the only place the locale is available
// while the page is still being rendered on the server, and putting the shell
// here keeps every page statically generated (generateStaticParams below).
//
// `lang` and `dir` go on <html> and nowhere else. A wrapper <div> with lang="ar"
// cannot do the job: screen readers, the browser's translate prompt and search
// engines all read the language of the *document*, so an Arabic page marked
// lang="en" is read aloud in an English voice and offered a translation.
import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import Script from 'next/script';
import { Analytics } from '@vercel/analytics/next';
import { notFound } from 'next/navigation';
import { headers } from 'next/headers';
import { baseUrlFrom } from '@/lib/seo/base-url';
import '../globals.css';
import '../legacy-tokens.css';
import '../vg.css';
import '../responsive.css';
import { Providers } from '@/components/providers';
import GoldenCursorTrail from '@/components/ui/GoldenCursorTrail';
import SafeAreaFix from '@/components/layout/SafeAreaFix';
import ThemeColorSync from '@/components/layout/ThemeColorSync';
import { Navbar } from '@/components/layout/navbar';
import { Footer } from '@/components/layout/footer';
import { BottomNav } from '@/components/layout/BottomNav';
import {
  SUPPORTED_LOCALES,
  htmlLangAttributes,
  isSupportedLocale,
} from '@/lib/i18n/locales';

// Fonts ship WITH the app (src/fonts, from the open-source @fontsource packages: SIL OFL)
// instead of being downloaded from Google while building. Vercel's builds were failing
// at random with "next/font ... Cannot read properties of null" whenever Google's font
// service answered badly. Same families, weights and CSS variables as before.
const cormorant = localFont({
  src: [
    { path: '../../fonts/cormorant-garamond-latin-300-normal.woff2', weight: '300', style: 'normal' },
    { path: '../../fonts/cormorant-garamond-latin-400-normal.woff2', weight: '400', style: 'normal' },
    { path: '../../fonts/cormorant-garamond-latin-600-normal.woff2', weight: '600', style: 'normal' },
    { path: '../../fonts/cormorant-garamond-latin-300-italic.woff2', weight: '300', style: 'italic' },
    { path: '../../fonts/cormorant-garamond-latin-400-italic.woff2', weight: '400', style: 'italic' },
    { path: '../../fonts/cormorant-garamond-latin-600-italic.woff2', weight: '600', style: 'italic' },
  ],
  variable: '--font-cormorant',
  display: 'swap',
});
const dmSans = localFont({
  src: [
    { path: '../../fonts/dm-sans-latin-300-normal.woff2', weight: '300', style: 'normal' },
    { path: '../../fonts/dm-sans-latin-400-normal.woff2', weight: '400', style: 'normal' },
    { path: '../../fonts/dm-sans-latin-500-normal.woff2', weight: '500', style: 'normal' },
  ],
  variable: '--font-dm-sans',
  display: 'swap',
});
const spaceMono = localFont({
  src: [
    { path: '../../fonts/space-mono-latin-400-normal.woff2', weight: '400', style: 'normal' },
    { path: '../../fonts/space-mono-latin-700-normal.woff2', weight: '700', style: 'normal' },
  ],
  variable: '--font-space-mono',
  display: 'swap',
  preload: false,
});
// Cairo: one family per script; responsive.css chains them into --font-cairo
// (the browser picks the file that actually has the glyph). Cairo ships 300-600
// only — see the Arabic type rules in globals.css for why nothing may ask for
// 700 or 900.
const cairoLatin = localFont({
  src: [
    { path: '../../fonts/cairo-latin-300-normal.woff2', weight: '300', style: 'normal' },
    { path: '../../fonts/cairo-latin-400-normal.woff2', weight: '400', style: 'normal' },
    { path: '../../fonts/cairo-latin-500-normal.woff2', weight: '500', style: 'normal' },
    { path: '../../fonts/cairo-latin-600-normal.woff2', weight: '600', style: 'normal' },
  ],
  variable: '--font-cairo-latin',
  display: 'swap',
  preload: false,
});
const cairoArabic = localFont({
  src: [
    { path: '../../fonts/cairo-arabic-300-normal.woff2', weight: '300', style: 'normal' },
    { path: '../../fonts/cairo-arabic-400-normal.woff2', weight: '400', style: 'normal' },
    { path: '../../fonts/cairo-arabic-500-normal.woff2', weight: '500', style: 'normal' },
    { path: '../../fonts/cairo-arabic-600-normal.woff2', weight: '600', style: 'normal' },
  ],
  variable: '--font-cairo-arabic',
  display: 'swap',
  preload: false,
});

// PI-6: the canonical base, derived from the env or the request's Host, with an
// error when neither exists. It used to fall back to the testnet deployment, so
// a mainnet page advertised the other network's canonical URL.
async function siteUrl(): Promise<URL> {
  return new URL(baseUrlFrom(await headers()));
}

// The title and the description follow the page's language: an Arabic page
// used to carry the English title in the tab, in search results and in every
// link preview.
const SITE_COPY = {
  en: {
    title: 'Va Travel — Beyond Every Horizon',
    description: 'Trip planning with Va Travel. Hotel bookings are not open yet.',
  },
  ar: {
    title: 'Va Travel — أبعد من كل أفق',
    description: 'تخطيط الرحلات مع Va Travel. حجوزات الفنادق غير متاحة بعد.',
  },
} as const;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const copy = SITE_COPY[locale === 'ar' ? 'ar' : 'en'];
  return await buildMetadata(copy);
}

async function buildMetadata(copy: { title: string; description: string }): Promise<Metadata> {
  return {
  title: { default: copy.title, template: '%s | Va Travel' },
  description: copy.description,
  manifest: '/manifest.json',
  // Each deployment (Testnet / Mainnet) advertises its own address in link previews.
  metadataBase: await siteUrl(),
  other: {
    'mobile-web-app-capable': 'yes',
    'apple-mobile-web-app-capable': 'yes',
    'apple-mobile-web-app-status-bar-style': 'black-translucent',
  },
  };
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
  // Lets the page use the full screen and read the safe-area insets (notches, and the
  // Android buttons that Pi Browser draws over the page) so the bottom bar is never hidden.
  viewportFit: 'cover',
  // The app starts dark; ThemeColorSync switches this when the theme changes.
  themeColor: '#060610',
};

export default async function LocaleLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isSupportedLocale(locale)) {notFound();}

  // lang, dir and data-locale for the document, derived in one place.
  const htmlAttrs = htmlLangAttributes(locale);
  const isRTL = htmlAttrs.dir === 'rtl';

  return (
    <html
      {...htmlAttrs}
      className={`${cormorant.variable} ${dmSans.variable} ${spaceMono.variable} ${cairoLatin.variable} ${cairoArabic.variable}`}
      suppressHydrationWarning
    >
      <head>
        {/* PI-10: the Pi SDK is loaded from the head, before interaction. The
            provider polls for `window.Pi` for 25 s as a fallback, so a slow CDN
            is survivable either way - but a script in the body arrives after
            hydration, which is why sign-in on a slow connection used to report
            "Pi Browser was not detected" while the SDK was still on its way. */}
        <Script src="https://sdk.minepi.com/pi-sdk.js" strategy="beforeInteractive" />
      </head>
      <body suppressHydrationWarning>
        <SafeAreaFix />
        <GoldenCursorTrail />
        <Providers locale={locale}>
          <ThemeColorSync />
          <Navbar locale={locale} isRTL={isRTL} />
          <main>
            {children}
          </main>
          <div className="vg-desktop-footer">
            <Footer locale={locale} isRTL={isRTL} />
          </div>
          <BottomNav locale={locale} />
        </Providers>
        <Analytics />
      </body>
    </html>
  );
}

export async function generateStaticParams() {
  return SUPPORTED_LOCALES.map((locale) => ({ locale }));
}
