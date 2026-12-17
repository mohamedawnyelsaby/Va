// PATH: src/app/[locale]/plan/[id]/page.tsx
// One saved trip, for its owner only. A plan that does not match the schema is
// reported as such rather than half-rendered.

import { getServerSession } from 'next-auth';
import { notFound, redirect } from 'next/navigation';
import Link from 'next/link';
import { authOptions } from '@/lib/auth/options';
import { prisma } from '@/lib/db';
import { planDocumentSchema, type PlanDocument } from '@/lib/plan/schema';
import { PlanScreen } from '@/components/plan/PlanScreen';
import { planWords } from '@/components/plan/words';
import s from '@/components/plan/plan.module.css';

export const dynamic = 'force-dynamic';

interface Props {
  params: Promise<{ locale: string; id: string }>;
}

export default async function TripPage({ params }: Props) {
  const { locale, id } = await params;
  const session = await getServerSession(authOptions);
  const userId = session?.user?.id;
  if (!userId) {
    redirect(`/${locale}/auth/signin?callbackUrl=${encodeURIComponent(`/${locale}/plan/${id}`)}`);
  }

  const words = planWords(locale);
  const notHere = (
    <div className={s.page} dir={locale === 'ar' ? 'rtl' : 'ltr'}>
      <div className={s.wrap}>
        <h1 className={s.title}>{words.notFoundTitle}</h1>
        <p className={s.sub}>{words.notFoundBody}</p>
        <Link className={s.btn} href={`/${locale}/plan`}>
          {words.backToTrips}
        </Link>
      </div>
    </div>
  );

  let trip: { id: string; plan: unknown; shareEnabled: boolean; shareToken: string | null } | null = null;
  try {
    trip = await prisma.trip.findFirst({
      where: { id, userId, status: 'active' },
      select: { id: true, plan: true, shareEnabled: true, shareToken: true },
    });
  } catch {
    // The database could not be read. That is not the same as "no such trip",
    // and it must not surface as the app's error boundary.
    return notHere;
  }
  if (!trip) {notFound();}

  const parsed = planDocumentSchema.safeParse(trip.plan as unknown as PlanDocument);
  if (!parsed.success) {
    return (
      <div className={s.page} dir={locale === 'ar' ? 'rtl' : 'ltr'}>
        <div className={s.wrap}>
          <div className={s.banner}>
            <p style={{ margin: '0 0 10px' }}>{words.notFoundBody}</p>
            <Link className={s.btn} href={`/${locale}/plan`}>
              {words.backToTrips}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <PlanScreen
      plan={parsed.data}
      tripId={trip.id}
      locale={locale}
      share={{ enabled: trip.shareEnabled, token: trip.shareEnabled ? trip.shareToken : null }}
    />
  );
}
