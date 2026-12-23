/* ============================================================
   PATH: app/[locale]/hotels/page.tsx
   ============================================================ */

'use client';

import { useState, useEffect, useCallback, useRef, use } from 'react';
import Link from 'next/link';
import styles from './page.module.css';
import { formatCurrency } from '@/lib/utils';
import { parseStayParams, stayQuery } from '@/lib/stay';
import { arabicResultUnit } from '@/lib/i18n/formatters';
import { t } from '@/lib/i18n/translations';

interface ApiHotel {
  id: string;
  name: string;
  city: string;
  country: string;
  starRating: number;
  rating: number;
  reviewCount: number;
  pricePerNight: number;
  currency: string;
  thumbnail?: string | null;
  isFeatured?: boolean;
  discountRate?: number;
}

interface HotelsResponse {
  hotels: ApiHotel[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

const STAR_FILTERS = [
  { label: 'All', ar: 'الكل', stars: 0 },
  { label: '5★', ar: '5★', stars: 5 },
  { label: '4★', ar: '4★', stars: 4 },
];


export default function HotelsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = use(params);
  const isAr = locale === 'ar';

  const [hotels, setHotels] = useState<ApiHotel[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [catalogueOpen, setCatalogueOpen] = useState<boolean | null>(null);

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [starFilter, setStarFilter] = useState(0);
  const [sortBy, setSortBy] = useState<'rating' | 'price'>('rating');
  const [errorDetail, setErrorDetail] = useState('');
  const [ready, setReady] = useState(false);
  const [stayQs, setStayQs] = useState(''); // dates/guests carried over to the hotel page

  // Other pages link here as /hotels?city=Dubai or /hotels?q=Dubai (cities page,
  // search page, home search box, hotel breadcrumb). This page used to ignore
  // both, so those links just showed every hotel. Read once on mount; the first
  // fetch waits for this so there's no flash of unfiltered results.
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const initial = (sp.get('q') || sp.get('city') || '').trim().slice(0, 100);
    if (initial) {
      setSearchInput(initial);
      setSearch(initial);
    }
    const stay = stayQuery(parseStayParams(window.location.search));
    if (stay) { setStayQs(`?${stay}`); }
    setReady(true);
  }, []);

  // Debounce the search box so every keystroke doesn't fire a request.
  useEffect(() => {
    const t = setTimeout(() => { setSearch(searchInput); setPage(1); }, 400);
    return () => clearTimeout(t);
  }, [searchInput]);

  const fetchAbort = useRef<AbortController | null>(null);

  const fetchHotels = useCallback(async () => {
    fetchAbort.current?.abort();
    const controller = new AbortController();
    fetchAbort.current = controller;

    setLoading(true);
    setError(false);
    setErrorDetail('');
    try {
      const q = new URLSearchParams({
        page: String(page),
        limit: '12',
        sortBy: sortBy === 'rating' ? 'rating' : 'pricePerNight',
        order: sortBy === 'rating' ? 'desc' : 'asc',
      });
      if (search) {q.set('search', search);}
      if (starFilter > 0) {q.set('starRating', String(starFilter));}

      const res = await fetch(`/api/hotels?${q}`, { signal: controller.signal });
      if (!res.ok) {throw new Error(`HTTP ${res.status}`);}
      const data: HotelsResponse = await res.json();
      setHotels(data.hotels || []);
      setTotal(data.pagination?.total ?? 0);
      setTotalPages(data.pagination?.totalPages ?? 1);
      setCatalogueOpen(data.pagination?.limit !== 0);
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {return;}
      setError(true);
      setErrorDetail(err instanceof Error ? err.message : 'network error');
      setHotels([]);
    } finally {
      setLoading(false);
    }
  }, [page, sortBy, search, starFilter]);

  useEffect(() => { if (ready) {fetchHotels();} }, [ready, fetchHotels]);

  const FILTERS_EN = STAR_FILTERS.map((f) => f.label);
  const FILTERS_AR = STAR_FILTERS.map((f) => f.ar);

  return (
    <div className={styles.main} dir={isAr ? 'rtl' : 'ltr'}>

      {/* ── Page Header ── */}
      <div className={styles.pageHeader}>
        <div>
          <p className="text-label muted">{isAr ? 'اكتشف' : 'Discover'}</p>
          <h1 className={`text-h1 ${styles.pageTitle}`}>
            {isAr ? 'الفنادق' : 'Hotels'}
          </h1>
        </div>
      </div>

      {/* ── Search Bar ── */}
      <div className={styles.searchWrap}>
        <div className={styles.searchBox}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={styles.searchIcon}>
            <circle cx="11" cy="11" r="8"/>
            <path d="m21 21-4.35-4.35"/>
          </svg>
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder={isAr ? 'ابحث عن فندق أو مدينة...' : 'Search hotels or cities...'}
            className={styles.searchInput}
          />
        </div>
      </div>

      {/* ── Filters ── */}
      <div className={styles.filtersRow}>
        {(isAr ? FILTERS_AR : FILTERS_EN).map((label, i) => (
          <button
            key={STAR_FILTERS[i].label}
            onClick={() => { setStarFilter(STAR_FILTERS[i].stars); setPage(1); }}
            className={`${styles.filterChip} ${starFilter === STAR_FILTERS[i].stars ? styles.filterActive : ''}`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* ── Sort Row ── */}
      <div className={styles.sortRow}>
        <span className="text-small muted">
          {loading ? '...' : (isAr ? `${total} ${arabicResultUnit(total)}` : `${total} results`)}
        </span>
        <div className={styles.sortBtns}>
          <button
            onClick={() => setSortBy('rating')}
            className={`${styles.sortBtn} ${sortBy === 'rating' ? styles.sortActive : ''}`}
          >
            {isAr ? 'التقييم' : 'Rating'}
          </button>
          <button
            onClick={() => setSortBy('price')}
            className={`${styles.sortBtn} ${sortBy === 'price' ? styles.sortActive : ''}`}
          >
            {isAr ? 'السعر' : 'Price'}
          </button>
        </div>
      </div>

      {/* ── States ── */}
      {loading && (
        <div style={{ textAlign: 'center', padding: '3rem 0', color: 'var(--vg-text-3)' }}>
          {isAr ? 'جاري التحميل...' : 'Loading hotels...'}
        </div>
      )}

      {!loading && error && (
        <div style={{ textAlign: 'center', padding: '3rem 0', color: 'var(--vg-text-3)' }}>
          {isAr ? 'حدث خطأ في تحميل الفنادق. حاول مرة أخرى.' : 'Could not load hotels. Please try again.'}
          {errorDetail && <div style={{ fontSize: '0.75rem', opacity: 0.7, marginTop: '0.5rem' }}>({errorDetail})</div>}
        </div>
      )}

      {!loading && !error && hotels.length === 0 && (
        <div role="status" aria-live="polite" style={{ textAlign: 'center', padding: '3rem 0', color: 'var(--vg-text-3)' }}>
          {catalogueOpen === false
            ? (isAr ? 'قوائم الفنادق والحجوزات غير متاحة حالياً.' : 'Hotel listings and bookings are not open yet.')
            : (isAr ? 'لا توجد فنادق مطابقة لبحثك.' : 'No hotels match your search.')}
        </div>
      )}

      {/* ── Hotel Cards ── */}
      {!loading && !error && hotels.length > 0 && (
        <div className={styles.list}>
          {hotels.map((hotel, i) => (
            <Link
              key={hotel.id}
              href={`/${locale}/hotels/${hotel.id}${stayQs}`}
              className={styles.hotelCard}
              style={{ animationDelay: `${i * 60}ms`, textDecoration: 'none', color: 'inherit' }}
            >
              <div className={styles.hotelImg}>
                {hotel.thumbnail ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={hotel.thumbnail}
                    alt={hotel.name}
                    width={640}
                    height={400}
                    loading={i < 2 ? 'eager' : 'lazy'}
                    decoding="async"
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                ) : (
                  <span className={styles.hotelEmoji}>🏨</span>
                )}
                {hotel.isFeatured && (
                  <span className={styles.hotelTag}>{isAr ? 'مميز' : 'FEATURED'}</span>
                )}
              </div>

              <div className={styles.hotelInfo}>
                <div className={styles.hotelTop}>
                  <div>
                    <h3 className={styles.hotelName}>{hotel.name}</h3>
                    <p className={`text-small muted ${styles.hotelLoc}`}>
                      <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor">
                        <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/>
                      </svg>
                      {hotel.city}{hotel.country ? `, ${hotel.country}` : ''}
                    </p>
                  </div>
                  <div className={styles.hotelRating}>
                    <span className={styles.ratingNum}>{hotel.rating?.toFixed(1) ?? '—'}</span>
                    <span className={styles.ratingLabel}>
                      {(hotel.rating ?? 0) >= 9 ? (isAr ? 'استثنائي' : 'Exceptional')
                        : (hotel.rating ?? 0) >= 8 ? (isAr ? 'ممتاز' : 'Excellent')
                        : (isAr ? 'جيد' : 'Good')}
                    </span>
                  </div>
                </div>

                <div className={styles.hotelStars}>
                  {/* The star glyphs are decoration; the rating is what a screen reader needs (row 9). */}
                  <span role="img" aria-label={t(locale).hotelDetail.starRatingTemplate.replace('{count}', String(hotel.starRating || 0))}>
                    <span aria-hidden>{'★'.repeat(hotel.starRating || 0)}{'☆'.repeat(5 - (hotel.starRating || 0))}</span>
                  </span>
                  <span className="text-small muted">({(hotel.reviewCount ?? 0).toLocaleString()})</span>
                </div>

                <div className={styles.hotelFooter}>
                  <div className={styles.hotelPrice}>
                    <span className={styles.priceNum}>
                      {formatCurrency(hotel.pricePerNight, hotel.currency)}
                    </span>
                    <span className="text-small muted"> / {isAr ? 'ليلة' : 'night'}</span>
                  </div>
                  <span className={`btn btn-primary ${styles.bookBtn}`}>
                    {isAr ? 'عرض التفاصيل' : 'View Details'}
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}

      {/* ── Pagination ── */}
      {!loading && !error && totalPages > 1 && (
        <div style={{ display: 'flex', justifyContent: 'center', gap: '0.75rem', margin: '2rem 0' }}>
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
            className={styles.sortBtn}
            style={{ opacity: page <= 1 ? 0.4 : 1, cursor: page <= 1 ? 'not-allowed' : 'pointer' }}
          >
            {isAr ? 'السابق' : 'Previous'}
          </button>
          <span className="text-small muted" style={{ alignSelf: 'center' }}>
            {page} / {totalPages}
          </span>
          <button
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages}
            className={styles.sortBtn}
            style={{ opacity: page >= totalPages ? 0.4 : 1, cursor: page >= totalPages ? 'not-allowed' : 'pointer' }}
          >
            {isAr ? 'التالي' : 'Next'}
          </button>
        </div>
      )}

      <div style={{ height: '100px' }} />
    </div>
  );
}
