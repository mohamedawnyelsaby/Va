'use client';
// PATH: src/app/[locale]/plan/page.tsx
// The Plan tab: the brief form and the traveller's trips.
//
// Building a plan needs a signed-in account: the planner spends the owner's
// provider key, the same rule the chat follows. Four honest states are visible
// here, never discovered by pressing a button: the planner is off (the button
// is disabled and says why), the route refused because nobody is signed in
// (the banner says so and links to the sign-in page), the plan was built but
// not saved (the banner says so, with the one button that fixes it), and the
// free limit is used up (the reset time is named).

import { use, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { INTERESTS, PACES, MAX_TRIP_DAYS, daysBetween, type Pace, type PlanDocument } from '@/lib/plan/schema';
import { PlanScreen } from '@/components/plan/PlanScreen';
import { planWords } from '@/components/plan/words';
import s from '@/components/plan/plan.module.css';

const DRAFT_KEY = 'va_plan_draft_v1';
const REQUEST_TIMEOUT_MS = 50_000;
const SLOW_AFTER_MS = 15_000;

interface Status {
  available: boolean;
  reason?: string;
  signedIn: boolean;
  used: number;
  limit: number;
  resetAt: string | null;
}

interface TripCard {
  id: string;
  title: string;
  destination: string;
  startDate: string;
  endDate: string;
  travellers: number;
}

interface Props {
  params: Promise<{ locale: string }>;
}

const iso = (date: Date): string => {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

export default function PlanPage({ params }: Props) {
  const { locale } = use(params);
  const words = planWords(locale);
  const router = useRouter();

  const [status, setStatus] = useState<Status | null>(null);
  const [trips, setTrips] = useState<TripCard[] | null>(null);
  const [tripsFailed, setTripsFailed] = useState(false);
  const [destination, setDestination] = useState('');
  // Empty until the traveller picks them. These used to default to tomorrow and
  // tomorrow+5, so a visitor who chose nothing got a plan for a week nobody
  // chose - built, shown and offered to keep, with no sign it was a guess.
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [travellers, setTravellers] = useState(2);
  const [budgetAmount, setBudgetAmount] = useState('');
  const [pace, setPace] = useState<Pace>('balanced');
  const [interests, setInterests] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [slow, setSlow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The route needs a signed-in account. This is not an outage and not worth
  // retrying, so it gets its own state and its own link instead of the generic
  // "we could not read that" message.
  const [signInNeeded, setSignInNeeded] = useState(false);
  const [removed, setRemoved] = useState<string[]>([]);
  const [draft, setDraft] = useState<PlanDocument | null>(null);
  const [keeping, setKeeping] = useState(false);
  const [copied, setCopied] = useState(false);
  const requestId = useRef<string>('');

  const dayCount = startDate && endDate ? daysBetween(startDate, endDate) : 0;

  const loadTrips = useCallback(() => {
    setTripsFailed(false);
    fetch('/api/plan/list')
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('list failed'))))
      .then((body) => setTrips(Array.isArray(body.trips) ? body.trips : []))
      .catch(() => {
        setTrips([]);
        setTripsFailed(true);
      });
  }, []);

  useEffect(() => {
    let alive = true;
    fetch('/api/plan/status')
      .then((res) => res.json())
      .then((data: Status) => {
        if (!alive) {return;}
        setStatus(data);
        if (data.signedIn) {
          loadTrips();
        } else {
          setTrips([]);
        }
      })
      .catch(() => {if (alive) {setStatus({ available: false, signedIn: false, used: 0, limit: 5, resetAt: null });}});
    // The home card hands the trip over in the query string. A destination
    // there is a newer brief than anything this tab stored, so it wins: a
    // stored draft used to reopen the previous plan even after the visitor had
    // searched for somewhere else and pressed "Plan this trip".
    let wantedDestination = '';
    try {
      const incoming = new URLSearchParams(window.location.search);
      wantedDestination = incoming.get('destination')?.trim().slice(0, 80) ?? '';
      if (wantedDestination) {setDestination(wantedDestination);}
      const start = incoming.get('start');
      if (start && /^\d{4}-\d{2}-\d{2}$/.test(start)) {setStartDate(start);}
      const end = incoming.get('end');
      if (end && /^\d{4}-\d{2}-\d{2}$/.test(end)) {setEndDate(end);}
      const people = Number(incoming.get('travellers'));
      if (Number.isInteger(people) && people >= 1 && people <= 12) {setTravellers(people);}
    } catch { /* no query string */ }

    try {
      const saved = sessionStorage.getItem(DRAFT_KEY);
      if (saved && wantedDestination) {
        // The URL asked for a new trip. Drop the stored one too, so it cannot
        // come back on the next visit to this page.
        sessionStorage.removeItem(DRAFT_KEY);
      } else if (saved) {
        setDraft(JSON.parse(saved) as PlanDocument);
      }
    } catch { /* no draft, or storage blocked */ }
    return () => {alive = false;};
  }, [loadTrips]);

  // "All trips" on a plan built before signing in. That plan is rendered at
  // /<locale>/plan - the same URL as the form - so a Link to it changed nothing
  // and the plan stayed on screen with no way back to the form. Leaving is this
  // page's job: clear the draft and show the form again.
  const leaveDraft = useCallback(() => {
    try {sessionStorage.removeItem(DRAFT_KEY);} catch { /* storage blocked */ }
    setDraft(null);
    setRemoved([]);
    setError(null);
    router.replace(`/${locale}/plan`);
  }, [locale, router]);

  const toggleInterest = (interest: string) => {
    setInterests((current) =>
      current.includes(interest)
        ? current.filter((item) => item !== interest)
        : current.length >= 3
          ? current
          : [...current, interest]
    );
  };

  const briefText = useCallback((): string => {
    return [
      `Plan a trip to ${destination || '(destination)'}.`,
      `Dates: ${startDate || 'not chosen'} to ${endDate || 'not chosen'}${dayCount > 0 ? ` (${dayCount} days)` : ''}.`,
      `Travellers: ${travellers}.`,
      budgetAmount ? `Budget: ${budgetAmount} Pi.` : 'No budget set.',
      `Pace: ${pace}.`,
      interests.length > 0 ? `Interests: ${interests.join(', ')}.` : '',
    ]
      .filter(Boolean)
      .join('\n');
  }, [destination, startDate, endDate, dayCount, travellers, budgetAmount, pace, interests]);

  async function copyBrief() {
    try {
      await navigator.clipboard.writeText(briefText());
    } catch {
      const field = document.createElement('textarea');
      field.value = briefText();
      field.style.cssText = 'position:fixed;opacity:0';
      document.body.appendChild(field);
      field.select();
      try {document.execCommand('copy');} catch { /* nothing else to try */ }
      field.remove();
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  }

  async function generate() {
    setError(null);
    setRemoved([]);
    setSignInNeeded(false);
    if (destination.trim().length < 2) {setError(words.invalidBrief); return;}
    if (!startDate || !endDate) {setError(words.pickDates); return;}
    if (endDate < startDate) {setError(words.invalidBrief); return;}
    // One number, one place: the same MAX_TRIP_DAYS the route, the prompt and
    // the plan schema read, so the message cannot drift from the rule.
    if (dayCount > MAX_TRIP_DAYS) {setError(words.tripTooLong(MAX_TRIP_DAYS)); return;}

    if (!requestId.current) {requestId.current = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;}

    setBusy(true);
    setSlow(false);
    const slowTimer = window.setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    const controller = new AbortController();
    const stop = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const res = await fetch('/api/plan/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          requestId: requestId.current,
          language: locale === 'ar' ? 'Arabic' : 'English',
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          brief: {
            destination: destination.trim(),
            startDate,
            endDate,
            travellers,
            // Pi is the only unit the app offers: Pi's own rule is that every
            // amount in the interface is in Pi, and a fiat figure here would
            // also need an exchange rate the app does not have.
            budget: budgetAmount ? { amount: Number(budgetAmount), unit: 'Pi' as const } : null,
            pace,
            interests,
          },
        }),
      });
      const data = await res.json().catch(() => ({}));

      // 401 is the route saying who may build a plan. The middleware answers it
      // too (the path is no longer public), so this reads the status and not the
      // body: either answer means the same thing to the traveller.
      if (res.status === 401) {
        setSignInNeeded(true);
        return;
      }
      if (res.status === 429) {
        const when = data.resetAt
          ? new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' }).format(new Date(data.resetAt))
          : '';
        // Two different 429s: this visitor's free plans for the day, and the
        // app's shared AI budget. Telling someone who built nothing that they
        // built five plans today would be a lie about what they did.
        setError(`${data.error === 'ai_budget_exhausted' ? words.budgetSpent : words.rateLimited} ${when}`.trim());
        return;
      }
      if (!res.ok || !data.plan) {
        const reason = data.error ?? 'ai_malformed';
        setError(
          reason === 'ai_unavailable'
            ? words.notConfigured
            : reason === 'ai_timeout'
              ? words.timeout
              : reason === 'ai_busy'
                ? words.busy
                : reason === 'invalid_brief'
                  ? words.invalidBrief
                  : reason === 'rate_limited'
                    ? words.rateLimited
                    : words.malformed
        );
        return;
      }

      if (data.tripId) {
        try {sessionStorage.removeItem(DRAFT_KEY);} catch { /* storage blocked */ }
        router.push(`/${locale}/plan/${data.tripId}`);
        return;
      }

      setDraft(data.plan as PlanDocument);
      setRemoved(Array.isArray(data.removed) ? data.removed : []);
      try {sessionStorage.setItem(DRAFT_KEY, JSON.stringify(data.plan));} catch { /* storage blocked */ }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      setError(words.timeout);
    } finally {
      window.clearTimeout(slowTimer);
      window.clearTimeout(stop);
      setBusy(false);
      setSlow(false);
    }
  }

  async function keepDraft() {
    if (!draft) {return;}
    setKeeping(true);
    try {
      const res = await fetch('/api/plan/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ plan: draft }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.tripId) {setError(words.editFailed); return;}
      try {sessionStorage.removeItem(DRAFT_KEY);} catch { /* storage blocked */ }
      router.push(`/${locale}/plan/${data.tripId}`);
    } catch {
      setError(words.editFailed);
    } finally {
      setKeeping(false);
    }
  }

  const available = status?.available ?? false;
  const remaining = status ? Math.max(0, status.limit - status.used) : 5;

  if (draft) {
    return (
      <PlanScreen
        plan={draft}
        tripId={null}
        locale={locale}
        onAllTrips={leaveDraft}
        onKeep={status?.signedIn ? keepDraft : undefined}
        keeping={keeping}
        notice={removed.length > 0 ? words.removedNotice(removed.length) : undefined}
      />
    );
  }

  return (
    <div className={s.page} dir={locale === 'ar' ? 'rtl' : 'ltr'}>
      <div className={s.wrap}>
        <div className={s.overline}>{words.overline}</div>
        <h1 className={s.title}>{words.formTitle}</h1>
        <p className={s.sub}>{words.formSub}</p>

        {status && !available ? (
          <div className={s.banner}>
            <p style={{ margin: '0 0 10px' }}>{words.notConfigured}</p>
            <button type="button" className={s.btn} onClick={copyBrief}>
              {copied ? words.copied : words.copyBrief}
            </button>
          </div>
        ) : null}

        {status?.signedIn && remaining === 0 ? (
          <div className={s.banner}>
            {words.rateLimited}{' '}
            {status.resetAt
              ? new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'short' }).format(new Date(status.resetAt))
              : ''}
          </div>
        ) : null}

        <div className={s.form}>
          <label className={s.row}>
            <span className={s.label}>{words.destination}</span>
            <input
              className={s.field}
              value={destination}
              maxLength={80}
              placeholder={words.destinationPlaceholder}
              onChange={(event) => setDestination(event.target.value)}
            />
          </label>

          <div className={s.fields}>
            <label className={s.row}>
              <span className={s.label}>{words.startDate}</span>
              <input
                type="date"
                className={s.field}
                value={startDate}
                min={iso(new Date())}
                onChange={(event) => {
                  setStartDate(event.target.value);
                  if (endDate && event.target.value && endDate < event.target.value) {setEndDate(event.target.value);}
                }}
              />
            </label>
            <label className={s.row}>
              <span className={s.label}>{words.endDate}</span>
              <input
                type="date"
                className={s.field}
                value={endDate}
                min={startDate || iso(new Date())}
                onChange={(event) => setEndDate(event.target.value)}
              />
            </label>
          </div>
          <p className={s.hint}>
            {!startDate || !endDate
              ? words.pickDates
              : `${dayCount > 0 ? words.dayCount(dayCount) : ''} ${dayCount > MAX_TRIP_DAYS ? `· ${words.tripTooLong(MAX_TRIP_DAYS)}` : ''}`}
          </p>

          <label className={s.row}>
            <span className={s.label}>{words.travellers}</span>
            <select className={s.field} value={travellers} onChange={(event) => setTravellers(Number(event.target.value))}>
              {Array.from({ length: 12 }, (_, index) => index + 1).map((count) => (
                <option key={count} value={count}>{count}</option>
              ))}
            </select>
          </label>

          <label className={s.row}>
            <span className={s.label}>{words.budget}</span>
            <input
              type="number"
              inputMode="decimal"
              min={0}
              className={s.field}
              value={budgetAmount}
              placeholder={words.budgetPlaceholder}
              onChange={(event) => setBudgetAmount(event.target.value)}
            />
            <span className={s.label}>Pi</span>
          </label>

          <div>
            <span className={s.label}>{words.pace}</span>
            <div className={s.seg} style={{ marginTop: 6 }}>
              {PACES.map((option) => (
                <button
                  key={option}
                  type="button"
                  className={`${s.segBtn} ${pace === option ? s.segOn : ''}`}
                  onClick={() => setPace(option)}
                  aria-pressed={pace === option}
                >
                  {option === 'relaxed' ? words.paceRelaxed : option === 'packed' ? words.pacePacked : words.paceBalanced}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className={s.label}>{words.interests}</span>
            <div className={s.seg} style={{ marginTop: 6 }}>
              {INTERESTS.map((interest) => (
                <button
                  key={interest}
                  type="button"
                  className={`${s.segBtn} ${interests.includes(interest) ? s.segOn : ''}`}
                  onClick={() => toggleInterest(interest)}
                  aria-pressed={interests.includes(interest)}
                >
                  {words.interestNames[interest] ?? interest}
                </button>
              ))}
            </div>
          </div>

          {signInNeeded ? (
            <div className={s.banner}>
              <p style={{ margin: '0 0 10px' }}>{words.signInRequired}</p>
              <Link href={`/${locale}/auth/signin`} className={s.btn}>{words.signIn}</Link>
            </div>
          ) : null}
          {error ? <p className={s.error}>{error}</p> : null}
          {busy && slow ? <p className={s.hint}>{words.slow}</p> : null}

          <button
            type="button"
            className={s.wide}
            onClick={generate}
            disabled={busy || !available}
          >
            {busy ? words.building : words.build}
          </button>
          <p className={s.formNote}>{words.formNote}</p>
        </div>

        <div className={s.sectionHead}>
          <span className={s.sectionTitle}>{words.yourTrips}</span>
        </div>
        {tripsFailed ? (
          <div className={s.banner}>
            <p style={{ margin: '0 0 10px' }}>{words.listFailed}</p>
            <button type="button" className={s.btn} onClick={loadTrips}>
              {words.retry}
            </button>
          </div>
        ) : trips && trips.length === 0 ? (
          <p className={s.hint}>{words.emptyList}</p>
        ) : null}
        {(trips ?? []).map((trip) => (
          <Link key={trip.id} href={`/${locale}/plan/${trip.id}`} className={s.tripCard}>
            <div>
              <div className={s.tripName}>{trip.title}</div>
              <div className={s.tripMeta}>
                {trip.startDate} → {trip.endDate} · {trip.travellers}
              </div>
            </div>
            <span className={s.chev}>›</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
