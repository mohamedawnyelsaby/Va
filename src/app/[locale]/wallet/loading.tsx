// PATH: src/app/[locale]/wallet/loading.tsx
// Payment history rows.
import { RouteLoading } from '@/components/ui/route-loading';

export default function WalletLoading() {
  return <RouteLoading variant="list" count={3} />;
}
