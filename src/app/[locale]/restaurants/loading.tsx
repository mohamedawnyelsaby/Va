// PATH: src/app/[locale]/restaurants/loading.tsx
// Card grid, same shape as the restaurant list.
import { RouteLoading } from '@/components/ui/route-loading';

export default function RestaurantsLoading() {
  return <RouteLoading variant="cards" count={6} />;
}
