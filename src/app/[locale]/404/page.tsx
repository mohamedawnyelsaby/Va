// src/app/[locale]/404/page.tsx
// Where a path that does not exist is answered.
//
// src/middleware.ts rewrites such a request here with a 404 status, before the
// response starts. It lives inside [locale], so the visitor keeps the header,
// the footer, the document's lang/dir and the page's language; a notFound()
// thrown during rendering would instead arrive after the 200 shell had been
// flushed, and the status could no longer be changed.
import { NotFoundBody } from '@/components/ui/not-found-body';

export default async function NotFoundPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return <NotFoundBody locale={locale} />;
}
