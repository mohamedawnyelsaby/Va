// PATH: src/app/[locale]/dashboard/loading.tsx
// Stat tiles first, then the recent-bookings rows.
import { RouteLoading } from '@/components/ui/route-loading';

export default function DashboardLoading() {
  return <RouteLoading variant="stats" count={3} />;
}
