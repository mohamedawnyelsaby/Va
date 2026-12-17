'use client';
// PATH: src/components/ui/route-loading.tsx
//
// The one place a route's loading.tsx gets its language from. Next does not
// hand params to loading.tsx, but the URL is right there, so every route file
// stays a two-line declaration instead of repeating locale detection.

import { usePathname } from 'next/navigation';
import { LoadingState, type LoadingVariant } from './loading-state';

export function RouteLoading({ variant, count }: { variant: LoadingVariant; count?: number }) {
  const pathname = usePathname() || '';
  const locale = pathname.split('/')[1] === 'ar' ? 'ar' : 'en';
  return <LoadingState variant={variant} count={count} locale={locale} />;
}

export default RouteLoading;
