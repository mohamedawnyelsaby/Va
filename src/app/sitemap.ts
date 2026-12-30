// src/app/sitemap.ts
import { MetadataRoute } from 'next';
import { headers } from 'next/headers';
import { baseUrlFrom } from '@/lib/seo/base-url';
import { HIDDEN_SLUGS } from '@/lib/features';
import { SUPPORTED_LOCALES } from '@/lib/i18n/locales';

// PI-6: the base URL is derived per request (src/lib/seo/base-url.ts). It used
// to fall back to the testnet deployment's host, so a mainnet sitemap pointed
// every entry at the other network whenever NEXTAUTH_URL was missing.
// Keep in sync with the supported locales in src/middleware.ts.
const LOCALES = SUPPORTED_LOCALES as readonly string[];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const BASE_URL = baseUrlFrom(await headers());
  const sitemap: MetadataRoute.Sitemap = [];

  // Static pages. Only a URL that really answers 200 belongs in here: '/faq'
  // was advertised with no faq page behind it, so every crawl reported a 404.
  const staticPages = [
    '',
    '/about',
    '/contact',
    '/privacy',
    '/terms',
    '/hotels',
    // '/attractions' and '/restaurants' are hidden until they can be booked.
  ].filter((page) => !HIDDEN_SLUGS.some((slug) => page.startsWith('/' + slug)));

  staticPages.forEach((page) => {
    LOCALES.forEach((locale) => {
      // No lastModified. It was `new Date()`, evaluated on every request
      // (this route is force-dynamic), so every URL claimed it had changed at
      // the moment of each crawl. A date that is always "now" tells a crawler
      // nothing and invites it to re-fetch the whole site every time; leaving
      // the field out lets it decide for itself.
      sitemap.push({
        url: `${BASE_URL}/${locale}${page}`,
        changeFrequency: 'daily',
        priority: page === '' ? 1.0 : 0.8,
        alternates: {
          languages: Object.fromEntries(
            LOCALES.map((l) => [l, `${BASE_URL}/${l}${page}`])
          ),
        },
      });
    });
  });

  // No city URLs. There is no /[locale]/cities/[slug] route, so every
  // /{locale}/cities/{slug} this block used to publish answered 404 - and the
  // query had no filter either, so it also published the demo cities that
  // /api/cities hides (a city is only a destination when it has a real,
  // bookable hotel: REAL_LISTING_WHERE). Add the route first, then advertise
  // the URLs with that same filter.

  return sitemap;
}

// Stays dynamic so BASE_URL is read from the environment at request time rather
// than baked in at build time: the same image is deployed to more than one
// domain (see NEXTAUTH_URL in the Docker/Railway build, where it may not be set
// during `next build`). The sitemap itself no longer reads the database, so a
// per-request render is cheap.
export const dynamic = 'force-dynamic';
