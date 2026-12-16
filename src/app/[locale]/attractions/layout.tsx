import { notFound } from 'next/navigation';
import { isVerticalEnabled } from '@/lib/features';

// Attractions cannot be booked yet (no supplier, no checkout), so the whole segment
// answers 404 until it can be. See src/lib/features.ts.
export default function AttractionsLayout({ children }: { children: React.ReactNode }) {
  if (!isVerticalEnabled('attraction')) { notFound(); }
  return <>{children}</>;
}
