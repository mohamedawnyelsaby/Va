// PATH: src/app/[locale]/hotels/loading.tsx
// Card grid, same shape as the hotel list that is arriving.
import { RouteLoading } from '@/components/ui/route-loading';

export default function HotelsLoading() {
  return <RouteLoading variant="cards" count={6} />;
}
