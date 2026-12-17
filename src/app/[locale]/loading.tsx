// PATH: src/app/[locale]/loading.tsx
//
// Every locale route that does not declare its own loading.tsx waits here.
// This boundary sits inside [locale]/layout.tsx, so the header, footer and
// bottom navigation stay on screen while the next page arrives, and the label
// follows the URL's language. It supersedes src/app/loading.tsx, which still
// only serves paths outside the locale segment (auth, API responses).
import { RouteLoading } from '@/components/ui/route-loading';

export default function LocaleLoading() {
  return <RouteLoading variant="spinner" />;
}
