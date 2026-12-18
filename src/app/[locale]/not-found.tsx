'use client';
// src/app/[locale]/not-found.tsx
// Rendered when a page calls notFound().
//
// A path that does not exist at all never reaches this file: Next answers it
// outside the locale layout (blank page, empty lang), so src/middleware.ts
// rewrites those paths to /[locale]/404 instead, where the same body renders
// with a real 404 status inside the layout. See the comment in middleware.ts.
import { usePathname } from 'next/navigation';
import { NotFoundBody } from '@/components/ui/not-found-body';

export default function LocaleNotFound() {
  const pathname = usePathname() || '';
  return <NotFoundBody locale={pathname.startsWith('/ar') ? 'ar' : 'en'} />;
}
