// PATH: src/app/[locale]/attractions/loading.tsx
// Card grid, same shape as the attraction list.
import { RouteLoading } from '@/components/ui/route-loading';

export default function AttractionsLoading() {
  return <RouteLoading variant="cards" count={8} />;
}
