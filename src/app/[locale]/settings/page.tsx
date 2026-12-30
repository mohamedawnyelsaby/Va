'use client';
// PATH: src/app/[locale]/settings/page.tsx
//
// The account settings page. Two rules govern every control here:
//   1. it writes through /api/user and shows what the server actually stored, or
//   2. it is visibly disabled and says why.
// Nothing on this page saves a value the app does not read back, and nothing
// offers a change the app cannot make.

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { signOut } from 'next-auth/react';
import { Globe, LogOut, Trash2, User as UserIcon, Wallet } from 'lucide-react';
import { SUPPORTED_LOCALES, type SupportedLocale } from '@/lib/i18n/locales';
import { SUPPORT_EMAIL } from '@/lib/contact';
import { clearSessionToken } from '@/lib/auth/session-token-client';
import { markSignedOutEverywhere } from '@/lib/auth/sign-out-marker';
import { VG, cardBase, inputBase, inputBlur, inputFocus, monoLabel } from '@/lib/tokens';

interface Account {
  id: string;
  email: string;
  name: string | null;
  piUsername: string | null;
  piWalletId: string | null;
  piBalance: number | null;
  preferences: { language: string } | null;
}

type Status = 'idle' | 'loading' | 'ready' | 'saving' | 'saved' | 'error';

const isSupportedLocale = (value: unknown): value is SupportedLocale =>
  typeof value === 'string' && (SUPPORTED_LOCALES as readonly string[]).includes(value);

/** Each language is named in itself, so the choice is readable in either locale. */
const LANGUAGE_NAMES: Record<SupportedLocale, string> = {
  en: 'English',
  ar: 'العربية',
};

interface Copy {
  overline: string;
  title: string;
  titleAccent: string;
  intro: string;
  profile: string;
  displayName: string;
  displayNameHint: string;
  email: string;
  emailHint: string;
  language: string;
  languageLabel: string;
  languageHint: string;
  save: string;
  saving: string;
  saved: string;
  saveFailed: string;
  nameInvalid: string;
  wallet: string;
  notRecorded: string;
  walletUsername: string;
  walletAddress: string;
  walletBalance: string;
  walletNone: string;
  walletNote: string;
  walletLink: string;
  sessions: string;
  sessionsBody: string;
  signOutEverywhere: string;
  signingOutEverywhere: string;
  signOutEverywhereFailed: string;
  danger: string;
  dangerBody: string;
  deleteConfirm: string;
  deleteConfirmHint: string;
  delete: string;
  deleting: string;
  deleteMismatch: string;
  deleteFailed: string;
  loading: string;
  loadFailed: string;
  sessionExpired: string;
  signIn: string;
}

const COPY: Record<SupportedLocale, Copy> = {
  en: {
    overline: 'Account',
    title: 'Your',
    titleAccent: 'Settings',
    intro: 'Profile, language and account. Changes save to your account.',
    profile: 'Profile',
    displayName: 'Display name',
    displayNameHint: 'Between 2 and 100 characters. Used on your bookings, confirmation emails and reviews.',
    email: 'Email',
    emailHint: 'Sign-in address. It comes from your Pi account and cannot be changed here.',
    language: 'Language',
    languageLabel: 'Interface language',
    languageHint:
      'Va Travel is translated into English and Arabic. Your choice is saved to your account and remembered on this device.',
    save: 'Save changes',
    saving: 'Saving',
    saved: 'Saved.',
    saveFailed: 'Could not save your changes.',
    nameInvalid: 'Enter a name of 2 to 100 characters.',
    wallet: 'Pi wallet',
    notRecorded: 'Not recorded',
    walletUsername: 'Pi username',
    walletAddress: 'Pi user ID',
    walletBalance: 'Balance recorded on your account',
    walletNone: 'No Pi wallet is linked to this account. Sign in with Pi to link one.',
    walletNote:
      'Read-only. A wallet is attached when you sign in with Pi, and it cannot be changed or removed from this page.',
    walletLink: 'Open wallet',
    sessions: 'Sessions',
    sessionsBody:
      'Signing out everywhere ends every session on every device, this one included. You will need to sign in again here, and on any other phone, tablet or browser where you were signed in.',
    signOutEverywhere: 'Sign out everywhere',
    signingOutEverywhere: 'Signing out',
    signOutEverywhereFailed: 'Could not sign out everywhere. Nothing was changed.',
    danger: 'Delete account',
    dangerBody:
      'Deleting removes your account, favourites, reviews and bookings. Accounts with payment history cannot be deleted here, because deleting them would erase payment and refund records. Support handles those.',
    deleteConfirm: 'Type DELETE to confirm',
    deleteConfirmHint: 'This cannot be undone.',
    delete: 'Delete my account',
    deleting: 'Deleting',
    deleteMismatch: 'Type DELETE exactly to confirm.',
    deleteFailed: 'Could not delete your account.',
    loading: 'Loading your settings',
    loadFailed: 'Could not load your account.',
    sessionExpired: 'Your session has ended. Sign in again to change your settings.',
    signIn: 'Sign in',
  },
  ar: {
    overline: 'الحساب',
    title: 'إعدادات',
    titleAccent: 'حسابك',
    intro: 'الملف الشخصي واللغة والحساب. تُحفظ التغييرات في حسابك.',
    profile: 'الملف الشخصي',
    displayName: 'الاسم المعروض',
    displayNameHint: 'من حرفين إلى 100 حرف. يُستخدم في حجوزاتك ورسائل التأكيد وتقييماتك.',
    email: 'البريد الإلكتروني',
    emailHint: 'عنوان تسجيل الدخول. يأتي من حساب Pi ولا يمكن تغييره من هنا.',
    language: 'اللغة',
    languageLabel: 'لغة الواجهة',
    languageHint: 'Va Travel مترجم إلى الإنجليزية والعربية. يُحفظ اختيارك في حسابك وعلى هذا الجهاز.',
    save: 'حفظ التغييرات',
    saving: 'جارٍ الحفظ',
    saved: 'تم الحفظ.',
    saveFailed: 'تعذّر حفظ التغييرات.',
    nameInvalid: 'أدخل اسمًا من حرفين إلى 100 حرف.',
    wallet: 'محفظة Pi',
    notRecorded: 'غير مسجّل',
    walletUsername: 'اسم مستخدم Pi',
    walletAddress: 'معرّف مستخدم Pi',
    walletBalance: 'الرصيد المسجّل في حسابك',
    walletNone: 'لا توجد محفظة Pi مرتبطة بهذا الحساب. سجّل الدخول بـ Pi لربط واحدة.',
    walletNote: 'للقراءة فقط. تُربط المحفظة عند تسجيل الدخول بـ Pi، ولا يمكن تغييرها أو إزالتها من هنا.',
    walletLink: 'فتح المحفظة',
    sessions: 'الجلسات',
    sessionsBody:
      'تسجيل الخروج من كل مكان ينهي كل جلسة على كل جهاز، بما في ذلك هذا الجهاز. ستحتاج إلى تسجيل الدخول من جديد هنا، وعلى أي هاتف أو جهاز لوحي أو متصفح آخر كنت مسجّلًا فيه.',
    signOutEverywhere: 'تسجيل الخروج من كل مكان',
    signingOutEverywhere: 'جارٍ تسجيل الخروج',
    signOutEverywhereFailed: 'تعذّر تسجيل الخروج من كل مكان. لم يتغيّر شيء.',
    danger: 'حذف الحساب',
    dangerBody:
      'الحذف يزيل حسابك ومفضلاتك وتقييماتك وحجوزاتك. الحسابات التي لديها سجل مدفوعات لا يمكن حذفها من هنا، لأن الحذف سيمحو سجلات المدفوعات والاسترداد. يتولى الدعم تلك الحالات.',
    deleteConfirm: 'اكتب DELETE للتأكيد',
    deleteConfirmHint: 'لا يمكن التراجع عن هذا الإجراء.',
    delete: 'احذف حسابي',
    deleting: 'جارٍ الحذف',
    deleteMismatch: 'اكتب DELETE تمامًا للتأكيد.',
    deleteFailed: 'تعذّر حذف حسابك.',
    loading: 'جارٍ تحميل الإعدادات',
    loadFailed: 'تعذّر تحميل حسابك.',
    sessionExpired: 'انتهت جلستك. سجّل الدخول من جديد لتغيير إعداداتك.',
    signIn: 'تسجيل الدخول',
  },
};

/** Truncates a wallet id for display; the full value stays available in the title. */
const shorten = (value: string) =>
  value.length <= 16 ? value : `${value.slice(0, 8)}…${value.slice(-6)}`;

const card: React.CSSProperties = {
  ...cardBase,
  padding: 'clamp(1.2rem, 4vw, 1.8rem)',
  marginBottom: '1.2rem',
};

const hint: React.CSSProperties = {
  fontFamily: 'var(--font-ui)',
  fontSize: VG.font.small,
  color: 'var(--vg-text-3)',
  lineHeight: 1.6,
  margin: '0.35rem 0 0',
};

const fieldLabel: React.CSSProperties = {
  ...monoLabel,
  display: 'block',
  marginBottom: '0.5rem',
};

export default function SettingsPage() {
  const params = useParams();
  const router = useRouter();
  const rawLocale = (params?.locale as string) || 'en';
  const locale: SupportedLocale = isSupportedLocale(rawLocale) ? rawLocale : 'en';
  const c = COPY[locale];

  const [status, setStatus] = useState<Status>('loading');
  const [account, setAccount] = useState<Account | null>(null);
  const [name, setName] = useState('');
  const [language, setLanguage] = useState<SupportedLocale>(locale);
  const [message, setMessage] = useState<string | null>(null);
  const [confirmText, setConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [signingOutAll, setSigningOutAll] = useState(false);
  const [signOutAllError, setSignOutAllError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setStatus('loading');
    try {
      const res = await fetch('/api/user', { headers: { Accept: 'application/json' } });
      if (res.status === 401) {
        setStatus('error');
        setMessage(c.sessionExpired);
        return;
      }
      const data = (await res.json().catch(() => null)) as Account | null;
      if (!res.ok || !data) {
        setStatus('error');
        setMessage(c.loadFailed);
        return;
      }
      setAccount(data);
      setName(data.name ?? '');
      const stored = data.preferences?.language;
      setLanguage(isSupportedLocale(stored) ? stored : locale);
      setStatus('ready');
    } catch {
      setStatus('error');
      setMessage(c.loadFailed);
    }
  }, [c.loadFailed, c.sessionExpired, locale]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length < 2 || trimmed.length > 100) {
      setStatus('error');
      setMessage(c.nameInvalid);
      return;
    }

    setStatus('saving');
    setMessage(null);
    try {
      const res = await fetch('/api/user', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: trimmed, language }),
      });
      const data = (await res.json().catch(() => null)) as (Account & { error?: string }) | null;
      if (!res.ok || !data) {
        setStatus('error');
        setMessage(data?.error ?? c.saveFailed);
        return;
      }
      setAccount(data);
      setName(data.name ?? '');
      setStatus('saved');
      setMessage(c.saved);
      if (language !== locale) {
        // The URL decides which translation renders, so move to the chosen
        // locale. The cookie the API just set keeps it for the next visit.
        router.push(`/${language}/settings`);
      }
    } catch {
      setStatus('error');
      setMessage(c.saveFailed);
    }
  }

  // Ends every session on every device, then ends this one. The order matters:
  // the increment has to succeed before this device drops its own credential,
  // or a failure would leave the visitor signed out here and signed in
  // everywhere else.
  async function handleSignOutEverywhere() {
    if (signingOutAll) {return;}
    setSignOutAllError(null);
    setSigningOutAll(true);
    try {
      const res = await fetch('/api/auth/sign-out-everywhere', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      });
      if (!res.ok) {
        setSignOutAllError(c.signOutEverywhereFailed);
        setSigningOutAll(false);
        return;
      }
      // This device goes too. The marker keeps the sign-in page from resuming
      // silently for the rest of this visit; an explicit tap on Sign in clears
      // it (src/app/[locale]/auth/signin/page.tsx).
      markSignedOutEverywhere();
      clearSessionToken();
      await signOut({ callbackUrl: `/${locale}` });
    } catch {
      setSignOutAllError(c.signOutEverywhereFailed);
      setSigningOutAll(false);
    }
  }

  async function handleDelete(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setDeleteError(null);
    if (confirmText !== 'DELETE') {
      setDeleteError(c.deleteMismatch);
      return;
    }

    setDeleting(true);
    try {
      const res = await fetch('/api/user', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm: 'DELETE' }),
      });
      const data = (await res.json().catch(() => null)) as
        | { error?: string; reauth?: boolean }
        | null;
      if (!res.ok) {
        // AUTH-6: the server wants a fresh sign-in before it deletes the
        // account. Send them through sign-in and back here, where the delete is
        // theirs to repeat on a session that is new enough.
        if (data?.reauth) {
          router.push(`/${locale}/auth/signin?callbackUrl=/${locale}/settings`);
          return;
        }
        setDeleteError(data?.error ?? c.deleteFailed);
        setDeleting(false);
        return;
      }
      // Deleting the account ends the session on both transports: signOut()
      // clears the NextAuth cookie, and the header token has to go with it or a
      // browser that carries its session in the token stays signed in.
      clearSessionToken();
      await signOut({ callbackUrl: `/${locale}` });
    } catch {
      setDeleteError(c.deleteFailed);
      setDeleting(false);
    }
  }

  if (status === 'loading' && !account) {
    return (
      <div
        style={{
          minHeight: '100vh',
          background: 'var(--vg-bg)',
          paddingTop: '80px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <div style={{ ...monoLabel, color: 'var(--vg-text-3)' }}>{c.loading}</div>
      </div>
    );
  }

  if (!account) {
    return (
      <div
        style={{
          minHeight: '100vh',
          background: 'var(--vg-bg)',
          paddingTop: '80px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <div style={{ ...card, maxWidth: '440px', textAlign: 'center' }}>
          <p style={{ ...hint, margin: '0 0 1.2rem' }}>{message ?? c.loadFailed}</p>
          <Link
            href={`/${locale}/auth/signin`}
            className="vg-btn-primary"
            style={{ textDecoration: 'none', display: 'inline-flex', justifyContent: 'center' }}
          >
            {c.signIn}
          </Link>
        </div>
      </div>
    );
  }

  const walletId = account.piWalletId;
  const balance = typeof account.piBalance === 'number' ? account.piBalance : 0;

  return (
    <div style={{ minHeight: '100vh', background: 'var(--vg-bg)', paddingTop: 'var(--navH)' }}>
      <div style={{ background: 'var(--vg-bg-surface)', borderBottom: '1px solid var(--vg-border)', padding: `clamp(2rem,5vw,3rem) ${VG.section.x}` }}>
        <div className="vg-overline" style={{ marginBottom: '0.9rem' }}>{c.overline}</div>
        <h1 className="vg-display" style={{ fontSize: 'clamp(1.8rem,5vw,3rem)', margin: 0 }}>
          {c.title} <em className="vg-italic">{c.titleAccent}</em>
        </h1>
        <p style={{ ...hint, maxWidth: '52ch' }}>{c.intro}</p>
      </div>

      <div style={{ padding: `clamp(1.5rem,4vw,2.5rem) ${VG.section.x}`, maxWidth: '720px', margin: '0 auto' }}>

        {/* ── Profile and language: the one form that saves ─────────────── */}
        <form onSubmit={handleSave} style={card} noValidate>
          <div className="vg-overline" style={{ marginBottom: '1rem' }}>
            <UserIcon size={12} aria-hidden /> {c.profile}
          </div>

          <div style={{ marginBottom: '1.4rem' }}>
            <label htmlFor="display-name" style={fieldLabel}>{c.displayName}</label>
            <input
              id="display-name"
              name="name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={100}
              autoComplete="name"
              aria-describedby="display-name-hint"
              style={inputBase}
              onFocus={(e) => Object.assign(e.currentTarget.style, inputFocus)}
              onBlur={(e) => Object.assign(e.currentTarget.style, inputBlur)}
            />
            <p id="display-name-hint" style={hint}>{c.displayNameHint}</p>
          </div>

          {/* An account created from Pi carries a placeholder address, not a
              mailbox. Showing it would look like broken data. */}
          {account.email && !account.email.endsWith('@pi.network') && (
            <div style={{ marginBottom: '1.4rem' }}>
              <span style={fieldLabel}>{c.email}</span>
              <div style={{ ...inputBase, color: 'var(--vg-text-2)' }}>{account.email}</div>
              <p style={hint}>{c.emailHint}</p>
            </div>
          )}

          <div style={{ marginBottom: '1.4rem' }}>
            <label htmlFor="language" style={fieldLabel}>
              {/* The icon needs its own flex row: Tailwind's preflight makes every
                  svg display:block, which would push it onto a line of its own. */}
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                <Globe size={12} aria-hidden />
                {c.languageLabel}
              </span>
            </label>
            <select
              id="language"
              name="language"
              value={language}
              onChange={(e) => setLanguage(isSupportedLocale(e.target.value) ? e.target.value : 'en')}
              aria-describedby="language-hint"
              style={inputBase}
            >
              {SUPPORTED_LOCALES.map((code) => (
                <option key={code} value={code}>{LANGUAGE_NAMES[code]}</option>
              ))}
            </select>
            <p id="language-hint" style={hint}>{c.languageHint}</p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
            <button
              type="submit"
              className="vg-btn-primary"
              disabled={status === 'saving'}
              style={{ opacity: status === 'saving' ? 0.6 : 1 }}
            >
              {status === 'saving' ? c.saving : c.save}
            </button>
            {message && (
              <span
                role="status"
                aria-live="polite"
                style={{
                  ...monoLabel,
                  color: status === 'error' ? 'var(--red)' : 'var(--vg-gold)',
                }}
              >
                {message}
              </span>
            )}
          </div>
        </form>

        {/* ── Pi wallet: read-only ─────────────────────────────────────── */}
        <section style={card} aria-labelledby="wallet-heading">
          <div className="vg-overline" id="wallet-heading" style={{ marginBottom: '1rem' }}>
            <Wallet size={12} aria-hidden /> {c.wallet}
          </div>

          {walletId ? (
            <>
              <dl style={{ margin: 0, display: 'grid', gap: '0.9rem' }}>
                <div>
                  <dt style={fieldLabel}>{c.walletUsername}</dt>
                  <dd style={{ margin: 0, fontFamily: 'var(--font-ui)', fontSize: VG.font.body, color: 'var(--vg-text)' }}>
                    {account.piUsername ?? c.notRecorded}
                  </dd>
                </div>
                <div>
                  <dt style={fieldLabel}>{c.walletAddress}</dt>
                  <dd
                    title={walletId}
                    style={{ margin: 0, fontFamily: 'var(--font-space-mono)', fontSize: VG.font.small, color: 'var(--vg-text)', wordBreak: 'break-all' }}
                  >
                    {shorten(walletId)}
                  </dd>
                </div>
                {/* Shown only when there is something to show: the balance is a
                    credit nothing can spend yet, and cashback is off (PAY-12). */}
                {balance > 0 && (
                  <div>
                    <dt style={fieldLabel}>{c.walletBalance}</dt>
                    <dd className="vg-stat-num" style={{ margin: 0, fontSize: '1.3rem' }}>π {balance}</dd>
                  </div>
                )}
              </dl>
              <p style={hint}>{c.walletNote}</p>
            </>
          ) : (
            <>
              <p style={{ ...hint, marginBottom: '1rem' }}>{c.walletNone}</p>
              <Link
                href={`/${locale}/wallet`}
                className="vg-btn-outline"
                style={{ textDecoration: 'none', display: 'inline-flex' }}
              >
                {c.walletLink}
              </Link>
            </>
          )}
        </section>

        {/* ── Sessions: ends every session everywhere, this one included ── */}
        <section style={card} aria-labelledby="sessions-heading">
          <div className="vg-overline" id="sessions-heading" style={{ marginBottom: '1rem' }}>
            <LogOut size={12} aria-hidden /> {c.sessions}
          </div>
          <p style={{ ...hint, marginBottom: '1.2rem' }}>{c.sessionsBody}</p>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="vg-btn-outline"
              onClick={handleSignOutEverywhere}
              disabled={signingOutAll}
              style={{ opacity: signingOutAll ? 0.6 : 1 }}
            >
              {signingOutAll ? c.signingOutEverywhere : c.signOutEverywhere}
            </button>
            {signOutAllError && (
              <span role="alert" style={{ ...monoLabel, color: 'var(--red)' }}>
                {signOutAllError}
              </span>
            )}
          </div>
        </section>

        {/* ── Delete account: real, with the payment-history guard ─────── */}
        <section
          style={{ ...card, borderColor: 'rgba(239,68,68,0.35)' }}
          aria-labelledby="danger-heading"
        >
          <div
            className="vg-overline"
            id="danger-heading"
            style={{ marginBottom: '1rem', color: 'var(--red)' }}
          >
            <Trash2 size={12} aria-hidden /> {c.danger}
          </div>
          <p style={{ ...hint, marginBottom: '1.2rem' }}>
            {c.dangerBody} <span style={{ color: 'var(--vg-text-2)' }}>{SUPPORT_EMAIL}</span>
          </p>

          <form onSubmit={handleDelete} noValidate>
            <label htmlFor="delete-confirm" style={fieldLabel}>{c.deleteConfirm}</label>
            <input
              id="delete-confirm"
              name="confirm"
              type="text"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              autoComplete="off"
              aria-describedby="delete-confirm-hint"
              style={{ ...inputBase, maxWidth: '260px' }}
            />
            <p id="delete-confirm-hint" style={hint}>{c.deleteConfirmHint}</p>

            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap', marginTop: '1rem' }}>
              <button
                type="submit"
                className="vg-btn-outline"
                disabled={deleting}
                style={{
                  borderColor: 'var(--red)',
                  color: 'var(--red)',
                  opacity: deleting ? 0.6 : 1,
                }}
              >
                {deleting ? c.deleting : c.delete}
              </button>
              {deleteError && (
                <span role="alert" style={{ ...monoLabel, color: 'var(--red)' }}>
                  {deleteError}
                </span>
              )}
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
