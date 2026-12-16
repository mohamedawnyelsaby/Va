import { notFound } from 'next/navigation';
import { isVerticalEnabled } from '@/lib/features';

// Restaurants cannot be booked yet (no supplier, no checkout), so the whole segment
// answers 404 until it can be. See src/lib/features.ts.
export default function RestaurantsLayout({ children }: { children: React.ReactNode }) {
  if (!isVerticalEnabled('restaurant')) { notFound(); }
  return <>{children}</>;
}
