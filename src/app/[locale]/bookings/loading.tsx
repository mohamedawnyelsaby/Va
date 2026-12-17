// PATH: src/app/[locale]/bookings/loading.tsx
// Booking rows, one per trip.
import { RouteLoading } from '@/components/ui/route-loading';

export default function BookingsLoading() {
  return <RouteLoading variant="list" count={4} />;
}
