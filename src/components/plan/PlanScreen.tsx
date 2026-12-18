'use client';
// PATH: src/components/plan/PlanScreen.tsx
// The saved trip: header, budget, the days, and the controls that change it.
// Also used for a plan built before signing in, where every control that needs
// an account is replaced by the one button that does work.

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { PlanDocument } from '@/lib/plan/schema';
import { planPiTotals, planAmount, PLAN_UNIT } from '@/lib/plan/display';
import { PlanView, type EditOutcome } from './PlanView';
import { checkText, planWords } from './words';
import s from './plan.module.css';

interface Props {
  plan: PlanDocument;
  tripId: string | null;
  locale: string;
  share?: { enabled: boolean; token: string | null };
  onKeep?: () => Promise<void>;
  keeping?: boolean;
  /**
   * How to leave a plan that is not a saved trip. It is rendered at the same URL
   * as the form, so a link back to that URL does nothing; the page that owns the
   * draft passes the handler that clears it and shows the form.
   */
  onAllTrips?: () => void;
  /** A line the page needs the traveller to see above the plan, such as what the planner dropped. */
  notice?: string;
}

export function PlanScreen({ plan: initialPlan, tripId, locale, share: initialShare, onKeep, keeping, onAllTrips, notice }: Props) {
  const words = planWords(locale);
  const router = useRouter();
  const [plan, setPlan] = useState<PlanDocument>(initialPlan);
  const [share, setShare] = useState(initialShare ?? { enabled: false, token: null });
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);
  const [copied, setCopied] = useState(false);

  const totals = planPiTotals(plan);
  const shareUrl =
    share.token && typeof window !== 'undefined'
      ? `${window.location.origin}/${locale}/t/${share.token}`
      : '';

  async function edit(op: Record<string, unknown>): Promise<EditOutcome> {
    if (!tripId) {return { ok: false, error: 'not_saved' };}
    try {
      const res = await fetch(`/api/plan/${tripId}/edit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...op,
          language: locale === 'ar' ? 'Arabic' : 'English',
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.plan) {
        return { ok: false, error: data.error ?? 'edit_failed', detail: data.detail };
      }
      setPlan(data.plan as PlanDocument);
      setJustSaved(true);
      window.setTimeout(() => setJustSaved(false), 2000);
      return { ok: true };
    } catch {
      return { ok: false, error: 'edit_failed' };
    }
  }

  async function toggleShare() {
    if (!tripId) {return;}
    setBusy('share');
    setError(null);
    try {
      const res = await fetch(`/api/plan/${tripId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ shareEnabled: !share.enabled }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.trip) {setError(words.editFailed); return;}
      setShare({ enabled: data.trip.shareEnabled, token: data.trip.shareToken });
    } catch {
      setError(words.editFailed);
    } finally {
      setBusy(null);
    }
  }

  async function copyLink() {
    if (!shareUrl) {return;}
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      const field = document.createElement('textarea');
      field.value = shareUrl;
      field.style.cssText = 'position:fixed;opacity:0';
      document.body.appendChild(field);
      field.select();
      try {document.execCommand('copy');} catch { /* nothing else to try */ }
      field.remove();
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  }

  async function remove() {
    if (!tripId) {return;}
    if (!window.confirm(words.confirmDelete)) {return;}
    setBusy('delete');
    try {
      const res = await fetch(`/api/plan/${tripId}`, { method: 'DELETE' });
      if (!res.ok) {setError(words.editFailed); return;}
      router.push(`/${locale}/plan`);
      router.refresh();
    } catch {
      setError(words.editFailed);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className={s.page} dir={locale === 'ar' ? 'rtl' : 'ltr'}>
      <div className={s.wrap}>
        <div className={s.top}>
          {onAllTrips ? (
            <button type="button" className={s.topBtn} onClick={onAllTrips}>
              ‹ {words.backToTrips}
            </button>
          ) : (
            <Link href={`/${locale}/plan`} className={s.topBtn}>
              ‹ {words.backToTrips}
            </Link>
          )}
          {justSaved ? <span className={s.overline}>{words.saved}</span> : null}
          {tripId ? (
            <div className={s.spacer} style={{ display: 'flex', gap: 8 }}>
              <button type="button" className={s.topBtn} onClick={toggleShare} disabled={busy === 'share'}>
                {busy === 'share' ? words.saving : words.share}
              </button>
              <button
                type="button"
                className={`${s.topBtn} ${s.btnDanger}`}
                onClick={remove}
                disabled={busy === 'delete'}
                aria-label={words.deleteTrip}
              >
                ✕
              </button>
            </div>
          ) : null}
        </div>

        <div className={s.overline}>
          {plan.days.length} {words.dayCount(plan.days.length).replace(/^\d+\s*/, '')} ·{' '}
          {plan.brief.travellers} · {plan.brief.destination}
        </div>
        <h1 className={s.title}>{plan.title}</h1>
        <p className={s.sub}>
          {plan.brief.destination} · {plan.brief.startDate} → {plan.brief.endDate}
        </p>
        {plan.summary ? <p className={s.summary}>{plan.summary}</p> : null}

        {notice ? <div className={s.banner}>{notice}</div> : null}

        {!tripId ? (
          <div className={`${s.banner} ${s.bannerGold}`}>
            <p style={{ margin: '0 0 10px' }}>{words.notSaved}</p>
            {onKeep ? (
              <button type="button" className={`${s.btn} ${s.btnGold}`} onClick={onKeep} disabled={keeping}>
                {keeping ? words.saving : words.signInToKeep}
              </button>
            ) : (
              <Link className={`${s.btn} ${s.btnGold}`} href={`/${locale}/auth/signin?callbackUrl=${encodeURIComponent(`/${locale}/plan`)}`}>
                {words.signInToKeep}
              </Link>
            )}
          </div>
        ) : null}

        {share.enabled && shareUrl ? (
          <div className={s.banner}>
            <p style={{ margin: '0 0 10px' }}>{words.shareOn}</p>
            <div className={s.row}>
              <input className={s.field} value={shareUrl} readOnly onFocus={(event) => event.currentTarget.select()} />
              <button type="button" className={s.btn} onClick={copyLink}>
                {copied ? words.copied : words.copyLink}
              </button>
            </div>
          </div>
        ) : null}

        <div className={s.card}>
          <div className={s.cardHead}>
            <span className={s.label}>{words.estimated}</span>
            <span className={s.big}>{planAmount(totals.estimated)}</span>
          </div>
          {totals.budget !== null ? (
            <>
              <div className={s.bar}>
                <i
                  className={`${s.barFill} ${totals.over ? s.barOver : ''}`}
                  style={{ width: `${Math.min(100, Math.round((totals.estimated / totals.budget) * 100))}%` }}
                />
              </div>
              <p className={s.over} style={totals.over ? undefined : { color: 'var(--tm)' }}>
                {totals.over
                  ? `${words.overBudget} ${planAmount(totals.estimated - totals.budget)}`
                  : `${words.ofBudget} ${planAmount(totals.budget)}`}
              </p>
            </>
          ) : (
            <p className={s.over} style={{ color: 'var(--tm)' }}>
              {words.planNote(PLAN_UNIT)}
            </p>
          )}
        </div>

        {error ? <p className={s.error}>{error}</p> : null}

        <PlanView plan={plan} locale={locale} editable={Boolean(tripId)} onEdit={edit} />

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
      </div>
    </div>
  );
}
