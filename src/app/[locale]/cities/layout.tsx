// src/app/[locale]/cities/layout.tsx
// The destinations list is a client component, so it cannot export metadata itself. Its
// <title>, description, canonical, hreflang alternates and og block are
// generated here, one level up, where they can run on the server.
import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/seo';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return pageMetadata({ locale, path: '/cities', page: 'cities' });
}

export default function CitiesLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
