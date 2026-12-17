// PATH: src/app/[locale]/cities/loading.tsx
// Card grid, same shape as the destinations list.
import { RouteLoading } from '@/components/ui/route-loading';

export default function CitiesLoading() {
  return <RouteLoading variant="cards" count={6} />;
}
