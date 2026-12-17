// PATH: src/app/[locale]/search/loading.tsx
// Result rows for the query that is running.
import { RouteLoading } from '@/components/ui/route-loading';

export default function SearchLoading() {
  return <RouteLoading variant="list" count={6} />;
}
