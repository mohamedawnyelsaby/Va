import { MetadataRoute } from 'next';
import { headers } from 'next/headers';
import { baseUrlFrom } from '@/lib/seo/base-url';

// robots.txt used to point crawlers at https://vatravel.com (not this site) and
// list three sitemap files this app does not serve. Only /sitemap.xml exists.
// PI-6: the base URL is derived per request; it used to fall back to the testnet
// deployment's host, which advertised the other network's sitemap.

export default async function robots(): Promise<MetadataRoute.Robots> {
  const BASE_URL = baseUrlFrom(await headers());
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: [
          '/api/',
          '/admin/',
          '/_next/',
          '/private/',
          '*/auth/*',
          '*/dashboard',
          '*/settings',
          '*/wallet',
          '*/profile',
          '*/bookings',
          '*/booking',
        ],
      },
      {
        userAgent: 'Googlebot',
        allow: '/',
        disallow: ['/api/', '/admin/', '/private/'],
        crawlDelay: 0,
      },
      {
        userAgent: 'Bingbot',
        allow: '/',
        disallow: ['/api/', '/admin/', '/private/'],
        crawlDelay: 1,
      },
    ],
    sitemap: [`${BASE_URL}/sitemap.xml`],
    host: BASE_URL,
  };
}
