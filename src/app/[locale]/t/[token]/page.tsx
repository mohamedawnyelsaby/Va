// PATH: src/app/[locale]/t/[token]/page.tsx
// A shared plan: read-only, no owner identity, no edit controls, and not
// indexed. Turning sharing off in the app makes this page 404 on the next
// request, because the lookup requires shareEnabled and an active trip.

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { prisma } from '@/lib/db';
import { isShareToken, shareLookupWhere } from '@/lib/plan/share';
import { planDocumentSchema, type PlanDocument } from '@/lib/plan/schema';
import { planAmount, planPiTotals, PLAN_UNIT } from '@/lib/plan/display';
import { PlanView } from '@/components/plan/PlanView';
import { checkText, planWords } from '@/components/plan/words';
import s from '@/components/plan/plan.module.css';

export const dynamic = 'force-dynamic';

interface Props {
  params: Promise<{ locale: string; token: string }>;
}

export const metadata: Metadata = {
  robots: { index: false, follow: false },
  title: 'A trip plan',
};

export default async function SharedPlanPage({ params }: Props) {
  const { locale, token } = await params;
  if (!isShareToken(token)) {notFound();}

  const words = planWords(locale);
  let trip: { plan: unknown } | null = null;
  let readFailed = false;
  try {
    trip = await prisma.trip.findFirst({
      where: shareLookupWhere(token),
      select: { plan: true },
    });
  } catch {
    // A database that cannot be read is not a plan that does not exist, and it
    // is not a broken page either: say what happened, in the app's own words.
    readFailed = true;
  }

  if (readFailed) {
    return (
      <div className={s.page} dir={locale === 'ar' ? 'rtl' : 'ltr'}>
        <div className={s.wrap}>
          <h1 className={s.title}>{words.notFoundTitle}</h1>
          <p className={s.sub}>{words.notFoundBody}</p>
        </div>
      </div>
    );
  }
  if (!trip) {notFound();}

  const parsed = planDocumentSchema.safeParse(trip.plan as unknown as PlanDocument);
  if (!parsed.success) {notFound();}

  const plan = parsed.data;
  const totals = planPiTotals(plan);

  return (
    <div className={s.page} dir={locale === 'ar' ? 'rtl' : 'ltr'}>
      <div className={s.wrap}>
        <div className={s.overline}>
          {words.dayCount(plan.days.length)} · {plan.brief.destination}
        </div>
        <h1 className={s.title}>{plan.title}</h1>
        <p className={s.sub}>
          {plan.brief.destination} · {plan.brief.startDate} → {plan.brief.endDate}
        </p>
        {plan.summary ? <p className={s.summary}>{plan.summary}</p> : null}

        <div className={s.card}>
          <div className={s.cardHead}>
            <span className={s.label}>{words.estimated}</span>
            <span className={s.big}>{planAmount(totals.estimated)}</span>
          </div>
        </div>

        <PlanView plan={plan} locale={locale} />

        {plan.checks.length > 0 ? (
          <div className={s.checks}>
            <div className={s.checksTitle}>{words.checks}</div>
            <ul>
              {plan.checks.map((check) => (
                <li key={check}>{checkText(check, words)}</li>
              ))}
            </ul>
          </div>
        ) : null}

        <p className={s.note}>{words.planNote(PLAN_UNIT)}</p>

        <Link className={`${s.btn} ${s.btnGold}`} href={`/${locale}/plan`}>
          {words.planYourOwn}
        </Link>
      </div>
    </div>
  );
}
