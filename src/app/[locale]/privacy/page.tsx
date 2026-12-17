// PATH: src/app/[locale]/privacy/page.tsx
import { LegalDocument } from '@/components/legal/LegalDocument';
import { legalCopy } from '@/lib/i18n/translations';

const CONTACT_EMAIL = 'mohamed.awny.00000@gmail.com';

export default async function PrivacyPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return <LegalDocument locale={locale} copy={legalCopy(locale).privacy} email={CONTACT_EMAIL} />;
}
