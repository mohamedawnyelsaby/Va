// src/app/[locale]/search/layout.tsx
// Site search is a client component, so it cannot export metadata itself. Its
// <title>, description, canonical, hreflang alternates and og block are
// generated here, one level up, where they can run on the server.
import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/seo';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return pageMetadata({ locale, path: '/search', page: 'search' });
}

export default function SearchLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
