// PATH: src/app/[locale]/terms/page.tsx
import { LegalDocument } from '@/components/legal/LegalDocument';
import { legalCopy } from '@/lib/i18n/translations';

const CONTACT_EMAIL = 'mohamed.awny.00000@gmail.com';

export default async function TermsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return <LegalDocument locale={locale} copy={legalCopy(locale).terms} email={CONTACT_EMAIL} />;
}
