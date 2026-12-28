'use client';
// PATH: src/app/[locale]/favorites/page.tsx
//
// FIX: this page used to read from `useWishlist()` (localStorage key
// `va_wishlist`), which only ever held a fixed list of 6 fictional
// "destination" cards (lib/wishlist.ts DESTINATIONS) — completely
// disconnected from the heart buttons on the actual hotel/attraction/
// restaurant pages (those wrote to a different, unrelated localStorage
// key and were never read back anywhere). A user could favorite a real
// hotel, get a "Saved to favorites" toast, and never see it again here.
// Now backed by the real /api/favorites endpoint (the Favorite table),
// the same one those heart buttons now use.
//
// F13: a failed load used to fall into `catch { setItems([]) }`, so a network
// error or a 5xx rendered the same "No saved places yet" screen as a genuinely
// empty account — a false statement about the user's own data. A failed GET is
// now its own error state: the shared LoadError the other account pages use,
// with the same copy and a retry that re-fetches. Only a real, empty 200 says
// the list is empty.

import Link from 'next/link';
import Image from 'next/image';
import { use, useEffect, useState, useCallback } from 'react';
import { useSession } from 'next-auth/react';
import styles from './page.module.css';
import { t } from '@/lib/i18n/translations';
import { formatCurrency } from '@/lib/utils';
import { LoadError } from '@/components/account/AccountStates';

interface Props {
  params: Promise<{ locale: string }>;
}

interface FavoriteItem {
  favoriteId: string;
  itemId: string;
  itemType: 'hotel' | 'attraction' | 'restaurant';
  name: string;
  city: string;
  country: string;
  thumbnail?: string | null;
  rating?: number | null;
  price?: number | null;
  currency?: string | null;
  priceRange?: string | null;
  /**
   * Whether the item's detail page can render. False means the card must not
   * be a link: /[locale]/<vertical>/<id> would answer 404. The route decides
   * this (src/lib/detail-availability.ts).
   */
  detailAvailable?: boolean;
}

const isAr = (locale: string) => locale === 'ar';

const ITEM_PATH: Record<FavoriteItem['itemType'], string> = {
  hotel: 'hotels',
  attraction: 'attractions',
  restaurant: 'restaurants',
};

export default function FavoritesPage({ params }: Props) {
  const { locale } = use(params);
  const ar = isAr(locale);
  const tr = t(locale);
  const f = tr.favorites;
  const { status } = useSession();

  const [items, setItems] = useState<FavoriteItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);

  const fetchFavorites = useCallback(async () => {
    if (status !== 'authenticated') {
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(false);
    try {
      const res = await fetch('/api/favorites?limit=50');
      // res.ok was never read here: a 4xx/5xx body fell through to
      // `data.favorites || []`, so a failed load looked like an empty account.
      if (!res.ok) {
        setLoadError(true);
        return;
      }
      const data = await res.json();
      setItems(data.favorites || []);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => { fetchFavorites(); }, [fetchFavorites]);

  const remove = async (item: FavoriteItem) => {
    setRemovingId(item.favoriteId);
    setRemoveError(null);
    const failedMsg = ar
      ? 'تعذّر حذف العنصر من المحفوظات. لم يُحذف شيء — حاول مرة أخرى.'
      : "Couldn't remove that saved place. Nothing was deleted, please try again.";
    try {
      const res = await fetch('/api/favorites', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ itemId: item.itemId, itemType: item.itemType }),
      });
      // res.ok was never read: a 4xx/5xx still filtered the card out, so a
      // failed delete looked like a successful one until the next reload.
      if (!res.ok) {
        setRemoveError(failedMsg);
        return;
      }
      setItems((prev) => prev.filter((x) => x.favoriteId !== item.favoriteId));
    } catch {
      setRemoveError(failedMsg);
    } finally {
      setRemovingId(null);
    }
  };

  const showSignInPrompt = status === 'unauthenticated';

  return (
    <div className={styles.main} dir={ar ? 'rtl' : 'ltr'}>
      <div className={styles.sh}>
        <div className={styles.st}>❤️ {tr.profile.menuSaved}</div>
      </div>

      {removeError && (
        <p role="alert" style={{ margin: '0 0 1rem', padding: '0.8rem 1rem', border: '1px solid var(--red)', color: 'var(--red)', borderRadius: '10px', fontSize: '0.9rem' }}>
          {removeError}
        </p>
      )}

      <div className={styles.dg}>
        {loading ? (
          <div className={styles.emptyState}>
            <div className={styles.emptyIco}>⏳</div>
            <div className={styles.emptyTitle}>{ar ? 'جاري التحميل...' : 'Loading...'}</div>
          </div>
        ) : showSignInPrompt ? (
          <div className={styles.emptyState}>
            <div className={styles.emptyIco}>🔒</div>
            <div className={styles.emptyTitle}>{ar ? 'سجّل الدخول لرؤية مفضلتك' : 'Sign in to see your favorites'}</div>
            <div className={styles.emptySub}>
              {ar ? 'المفضلة مرتبطة بحسابك حتى تظهر لك على أي جهاز.' : 'Favorites are tied to your account so they follow you across devices.'}
            </div>
            <Link href={`/${locale}/auth/signin?callbackUrl=${encodeURIComponent(`/${locale}/favorites`)}`} className={styles.emptyBtn}>
              {ar ? 'تسجيل الدخول' : 'Sign In'}
            </Link>
          </div>
        ) : loadError ? (
          <div style={{ gridColumn: '1 / -1' }}>
            <LoadError
              title={tr.account.loadErrorTitle}
              desc={tr.account.loadErrorDesc}
              retryLabel={tr.account.retry}
              onRetry={() => { void fetchFavorites(); }}
            />
          </div>
        ) : items.length === 0 ? (
          <div className={styles.emptyState}>
            <div className={styles.emptyIco}>🗺️</div>
            <div className={styles.emptyTitle}>{f.emptyTitle}</div>
            <div className={styles.emptySub}>
              {f.emptySub}
            </div>
            <Link href={`/${locale}`} className={styles.emptyBtn}>
              {f.emptyBtn}
            </Link>
          </div>
        ) : (
          items.map((item) => {
            // A card whose detail page answers 404 is not a link. Tapping it
            // used to take the user straight to a dead page; it says why
            // instead, and the heart above it still removes the item.
            const unavailable = item.detailAvailable === false;
            const body = (
              <>
                <div className={styles.dn}>{item.name}</div>
                <div className={styles.dc2}>{item.city}{item.country ? `, ${item.country}` : ''}</div>
                {item.price !== null && item.price !== undefined ? (
                  <div className={styles.dp}>
                    {formatCurrency(item.price, item.currency ?? undefined)}
                    {item.itemType === 'hotel' ? tr.home.perNight : ''}
                  </div>
                ) : null}
                {unavailable && <div className={styles.dna}>{f.detailUnavailable}</div>}
              </>
            );
            return (
              <div key={item.favoriteId} className={`${styles.dc} ${unavailable ? styles.dcOff : ''}`}>
                {item.thumbnail ? (
                  <Image src={item.thumbnail} alt={item.name} fill sizes="(max-width: 768px) 50vw, 300px" loading="lazy" />
                ) : (
                  <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '3rem', background: 'var(--bg-subtle, #1a1a2e)' }}>
                    {item.itemType === 'hotel' ? '🏨' : item.itemType === 'restaurant' ? '🍽️' : '🎟️'}
                  </div>
                )}
                <button
                  className={styles.wbtn}
                  onClick={() => remove(item)}
                  disabled={removingId === item.favoriteId}
                  aria-label={f.removeSaved}
                >
                  ❤️
                </button>
                {unavailable ? (
                  <div className={styles.di} style={{ color: 'inherit' }}>
                    {body}
                  </div>
                ) : (
                  <Link href={`/${locale}/${ITEM_PATH[item.itemType]}/${item.itemId}`} className={styles.di} style={{ textDecoration: 'none', color: 'inherit' }}>
                    {body}
                  </Link>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
