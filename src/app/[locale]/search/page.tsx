'use client';
// PATH: src/app/[locale]/search/page.tsx
import { useEffect, useRef, useState, Suspense } from 'react';
import { useSearchParams, useParams, useRouter } from 'next/navigation';
import { Search, Hotel, MapPin, Star, X } from 'lucide-react';
import Link from 'next/link';
import { ListingMedia } from '@/components/ui/ListingMedia';
import { formatCurrency } from '@/lib/utils';
import { VG } from '@/lib/tokens';
import { t } from '@/lib/i18n/translations';
import { arabicResultUnit } from '@/lib/i18n/formatters';

const isAr = (locale: string) => locale === 'ar';

// FE-11: the search field carried a placeholder and no name, so a screen reader
// announced an unnamed text box. Same shape as the navbar's A11Y map: the two
// locales the app serves, English for anything else.
const A11Y: Record<string, { searchInput: string }> = {
  en: { searchInput: 'Search hotels and cities' },
  ar: { searchInput: 'ابحث عن الفنادق والمدن' },
};

interface SearchResultItem {
  id: string;
  name: string;
  thumbnail?: string | null;
  city?: string;
  country?: string;
  rating?: number;
  pricePerNight?: number;
  priceRange?: string;
  ticketPrice?: number;
  currency?: string;
}

interface SearchCityItem {
  id: string;
  name: string;
  country?: string;
  description?: string;
  thumbnail?: string | null;
}

interface SearchResults {
  query: string;
  hotels: SearchResultItem[];
  cities: SearchCityItem[];
  attractions: SearchResultItem[];
  restaurants: SearchResultItem[];
  catalogueOpen?: boolean;
}

function SkeletonRow() {
  return (
    <div style={{ background: 'var(--vg-bg-card)', border: '1px solid var(--vg-border)', display: 'flex', gap: '1rem', padding: '1rem', overflow: 'hidden' }}>
      <div style={{ width: '80px', height: '80px', background: 'var(--vg-bg-surface)', flexShrink: 0, position: 'relative', overflow: 'hidden' }}>
        <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(90deg,transparent 0%,rgba(201,162,39,0.06) 50%,transparent 100%)', animation: 'shimmer 1.8s infinite' }} />
      </div>
      <div style={{ flex: 1 }}>
        {[60, 40, 30].map((w, i) => (
          <div key={i} style={{ height: '9px', background: 'var(--vg-bg-surface)', marginBottom: '0.5rem', width: `${w}%`, position: 'relative', overflow: 'hidden' }}>
            <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(90deg,transparent 0%,rgba(201,162,39,0.06) 50%,transparent 100%)', animation: `shimmer 1.8s infinite ${i * 0.15}s` }} />
          </div>
        ))}
      </div>
      <style>{'@keyframes shimmer{0%{transform:translateX(-100%)}100%{transform:translateX(100%)}}'}</style>
    </div>
  );
}

function ResultCard({ item, type, locale, sr }: { item: SearchResultItem; type: string; locale: string; sr: ReturnType<typeof t>['search'] }) {
  const href = `/${locale}/${type}/${item.id}`;

  return (
    <Link href={href} style={{ textDecoration: 'none', display: 'flex', gap: '1.1rem', background: 'var(--vg-bg-card)', border: '1px solid var(--vg-border)', padding: '1.1rem', transition: 'border-color 0.2s' }}
      onMouseEnter={e => (e.currentTarget as HTMLElement).style.borderColor = 'var(--vg-gold-border)'}
      onMouseLeave={e => (e.currentTarget as HTMLElement).style.borderColor = 'var(--vg-border)'}>
      <div style={{ width: '80px', height: '80px', flexShrink: 0, overflow: 'hidden', position: 'relative' }}>
        {/* The result's own photo, or a designed placeholder, never a stock photo of another listing. */}
        <ListingMedia
          src={item.thumbnail}
          alt={item.name}
          variant="thumb"
          sizes="80px"
          imageStyle={{ objectFit: 'cover', filter: 'brightness(0.75) saturate(0.7)' }}
        />
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.15rem', fontWeight: 300, color: 'var(--vg-text)', marginBottom: '0.3rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {item.name}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.4rem' }}>
          <MapPin size={11} color="var(--vg-text-3)" />
          <span style={{ fontFamily: 'var(--font-ui)', fontSize: VG.font.small, color: 'var(--vg-text-3)' }}>
            {item.city}, {item.country}
          </span>
        </div>
        {item.rating && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
            <Star size={11} style={{ color: 'var(--vg-star)', fill: 'var(--vg-star)' }} />
            <span style={{ fontFamily: 'var(--font-space-mono)', fontSize: VG.font.small, color: 'var(--vg-gold)' }}>
              {item.rating.toFixed(1)}
            </span>
          </div>
        )}
      </div>
      <div style={{ textAlign: 'end', flexShrink: 0 }}>
        {item.pricePerNight && (
          <div>
            <div className="vg-stat-num" style={{ fontSize: '0.9rem' }}>{formatCurrency(item.pricePerNight, item.currency)}</div>
            <div style={{ fontFamily: 'var(--font-space-mono)', fontSize: VG.font.micro, letterSpacing: '0.12em', color: 'var(--vg-text-3)' }}>{sr.perNightUnit}</div>
          </div>
        )}
        {item.ticketPrice && (
          <div>
            <div className="vg-stat-num" style={{ fontSize: '0.9rem' }}>{formatCurrency(item.ticketPrice, item.currency)}</div>
            <div style={{ fontFamily: 'var(--font-space-mono)', fontSize: VG.font.micro, letterSpacing: '0.12em', color: 'var(--vg-text-3)' }}>{sr.entryUnit}</div>
          </div>
        )}
      </div>
    </Link>
  );
}

function CityCard({ city, locale }: { city: SearchCityItem; locale: string }) {
  return (
    <Link href={`/${locale}/hotels?city=${encodeURIComponent(city.name)}`} style={{ textDecoration: 'none', display: 'flex', gap: '1.1rem', background: 'var(--vg-bg-card)', border: '1px solid var(--vg-border)', padding: '1.1rem', transition: 'border-color 0.2s' }}
      onMouseEnter={e => (e.currentTarget as HTMLElement).style.borderColor = 'var(--vg-gold-border)'}
      onMouseLeave={e => (e.currentTarget as HTMLElement).style.borderColor = 'var(--vg-border)'}>
      <div style={{ width: '80px', height: '80px', flexShrink: 0, overflow: 'hidden', position: 'relative' }}>
        <ListingMedia
          src={city.thumbnail}
          alt={city.name}
          variant="thumb"
          sizes="80px"
          imageStyle={{ objectFit: 'cover', filter: 'brightness(0.65) saturate(0.6)' }}
        />
      </div>
      <div style={{ flex: 1 }}>
        <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.15rem', fontWeight: 300, color: 'var(--vg-text)', marginBottom: '0.3rem' }}>{city.name}</div>
        <div style={{ fontFamily: 'var(--font-ui)', fontSize: VG.font.small, color: 'var(--vg-text-3)', marginBottom: '0.4rem' }}>{city.country}</div>
        {city.description && (
          <p style={{ fontFamily: 'var(--font-ui)', fontSize: VG.font.small, color: 'var(--vg-text-3)', lineHeight: 1.5, margin: 0, overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>
            {city.description}
          </p>
        )}
      </div>
    </Link>
  );
}

function SearchContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const params = useParams();
  const locale = (params.locale as string) || 'en';
  const ar = isAr(locale);
  const tr = t(locale);
  const sr = tr.search;
  const query = searchParams.get('q') || '';

  const [results, setResults] = useState<SearchResults | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [localQuery, setLocalQuery] = useState(query);
  const [currentQuery, setCurrentQuery] = useState(query);

  useEffect(() => {
    if (query.length >= 2) { setCurrentQuery(query); setLocalQuery(query); doSearch(query); }
  }, [query]);

  // Next 15 patches history.pushState, so the [query] effect above re-runs after
  // handleSearch pushes the URL — and handleSearch also called doSearch itself,
  // which sent two /api/search requests for one submit. Whichever path runs
  // second now finds the same query already in flight and returns. A failure
  // clears it, so pressing the button again retries instead of doing nothing.
  const lastQueried = useRef<string | null>(null);

  const doSearch = async (q: string) => {
    if (q.length < 2) {return;}
    if (lastQueried.current === q) {return;}
    lastQueried.current = q;
    setLoading(true);
    setFailed(false);
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(q)}&type=all&limit=8`);
      // A refused or broken search used to look like "no results": res.ok was
      // never checked, the error body was stored as if it were results, and the
      // page below (which only renders when results !== null) stayed blank. Say
      // that the search failed instead of showing an empty page.
      if (!res.ok) {throw new Error(`HTTP ${res.status}`);}
      const data = await res.json();
      setResults(data);
    } catch { lastQueried.current = null; setResults(null); setFailed(true); } finally { setLoading(false); }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    // FE-14: the URL changes through the router, not behind its back. A
    // pushState leaves Next's own state (and the Back button) disagreeing with
    // the address bar: Back returned to the previous query without re-running
    // the search, and a reload lost it. `replace` keeps the history clean - a
    // search is a refinement of the same page, not a new one - and `scroll:
    // false` keeps the results where the visitor was reading them.
    router.replace(`/${locale}/search?q=${encodeURIComponent(localQuery)}`, { scroll: false });
    setCurrentQuery(localQuery);
    doSearch(localQuery);
  };

  const total = results
    ? (results.hotels?.length || 0) + (results.cities?.length || 0)
    : 0;

  // Hotels and cities only. The attractions and restaurants groups are gone:
  // those verticals have no checkout and their pages answer 404 while the
  // catalogue is closed, so a group that could only ever be empty (or link to a
  // 404) must not be on the page. /api/search still returns them; nothing here
  // renders them.
  const SECTIONS = [
    { key: 'hotels', label: tr.nav.hotels, icon: Hotel },
    { key: 'cities', label: tr.nav.cities, icon: MapPin },
  ];

  return (
    <div dir={ar ? 'rtl' : 'ltr'} style={{ minHeight: '100vh', background: 'var(--vg-bg)', paddingTop: 'var(--navH)' }}>

      {/* Search header */}
      <div style={{ background: 'var(--vg-bg-surface)', borderBottom: '1px solid var(--vg-border)', padding: 'clamp(2.5rem,5vw,4rem) clamp(1.5rem,7vw,5rem)' }}>
        <div className="vg-overline" style={{ marginBottom: '1rem' }}>{sr.overline}</div>
        <h1 className="vg-display" style={{ fontSize: 'clamp(2rem,5vw,3.5rem)', marginBottom: '1.5rem' }}>
          {sr.titlePlain} <em className="vg-italic">{sr.titleEm}</em>
        </h1>

        <form onSubmit={handleSearch} style={{ display: 'flex', alignItems: 'stretch', maxWidth: '600px' }}>
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: '0.65rem', background: 'var(--vg-bg-card)', border: '1px solid var(--vg-border)', borderInlineEnd: 'none', padding: '0.9rem 1rem' }}>
            <Search size={14} color="var(--vg-text-3)" style={{ flexShrink: 0 }} />
            <input
              value={localQuery}
              onChange={e => setLocalQuery(e.target.value)}
              placeholder={sr.placeholder}
              aria-label={A11Y[locale]?.searchInput ?? A11Y.en.searchInput}
              style={{ flex: 1, background: 'none', border: 'none', outline: 'none', fontFamily: 'var(--app-font, var(--font-ar))', fontSize: VG.font.body, color: 'var(--vg-text)' }}
            />
            {localQuery && (
              <button type="button" onClick={() => setLocalQuery('')} aria-label={tr.common.close} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--vg-text-3)', padding: 0, minWidth: '44px', minHeight: '44px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <X size={13} />
              </button>
            )}
          </div>
          <button type="submit" className="vg-btn-primary" style={{ padding: '0.9rem 1.5rem' }}>{sr.searchBtn}</button>
        </form>
      </div>

      <div style={{ padding: 'clamp(2rem,5vw,4rem) clamp(1.5rem,7vw,5rem)', maxWidth: '800px', margin: '0 auto' }}>

        {!currentQuery && (
          <div style={{ textAlign: 'center', padding: '5rem 2rem' }}>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: '2.5rem', color: 'var(--vg-text-3)', marginBottom: '0.8rem' }}>{sr.startTitle}</div>
            <p style={{ fontFamily: 'var(--font-ui)', color: 'var(--vg-text-3)' }}>{sr.startSub}</p>
            <p role="status" style={{ fontFamily: 'var(--font-ui)', color: 'var(--vg-text-3)' }}>
              {ar ? 'يمكنك استكشاف الوجهات. حجوزات الفنادق غير متاحة حالياً.' : 'Explore destinations and plan your trip. Hotel bookings are not open yet.'}
            </p>
          </div>
        )}

        {loading && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1px', background: 'var(--vg-border)' }}>
            {Array.from({ length: 6 }).map((_, i) => <SkeletonRow key={i} />)}
          </div>
        )}

        {!loading && failed && currentQuery && (
          <div role="alert" style={{ textAlign: 'center', padding: '4rem 2rem' }}>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: '2.5rem', color: 'var(--vg-text-3)', marginBottom: '0.8rem' }}>
              {ar ? 'تعذّر إجراء البحث' : 'Search is unavailable'}
            </div>
            <p style={{ fontFamily: 'var(--font-ui)', color: 'var(--vg-text-3)' }}>
              {ar ? 'حدث خطأ أثناء البحث. حاول مرة أخرى.' : 'Something went wrong while searching. Please try again.'}
            </p>
          </div>
        )}

        {!loading && results && currentQuery && results.catalogueOpen === false && (
          <p role="status" aria-live="polite" style={{ color: 'var(--vg-text-3)', marginBottom: '1rem' }}>
            {ar ? 'قوائم الفنادق والحجوزات غير متاحة حالياً.' : 'Hotel listings and bookings are not open yet.'}
          </p>
        )}

        {!loading && results && currentQuery && (
          <>
            <div style={{ fontFamily: 'var(--font-ui)', fontSize: VG.font.body, color: 'var(--vg-text-3)', marginBottom: '2rem' }}>
              {total > 0
                ? sr.resultsTemplate.split(/(\{count\}|\{query\}|\{unit\})/).map((part, i) => {
                    if (part === '{count}') {return <span key={i} style={{ color: 'var(--vg-gold)', fontFamily: 'var(--font-space-mono)' }}>{total}</span>;}
                    if (part === '{query}') {return <span key={i} style={{ color: 'var(--vg-text-2)' }}>{currentQuery}</span>;}
                    // Arabic agrees the noun with the number (3 نتائج, 11 نتيجة).
                    if (part === '{unit}') {return arabicResultUnit(total);}
                    return part;
                  })
                : sr.noResultsTemplate.replace('{query}', currentQuery)
              }
            </div>

            {total === 0 && (
              <div style={{ textAlign: 'center', padding: '4rem 2rem' }}>
                <div style={{ fontFamily: 'var(--font-display)', fontSize: '2.5rem', color: 'var(--vg-text-3)', marginBottom: '0.8rem' }}>
                  {results.catalogueOpen === false
                    ? (ar ? 'حجوزات الفنادق غير متاحة بعد' : 'Hotel bookings are not open yet')
                    : sr.nothingFoundTitle}
                </div>
                <p style={{ fontFamily: 'var(--font-ui)', color: 'var(--vg-text-3)' }}>
                  {results.catalogueOpen === false
                    ? (ar ? 'لا توجد قوائم فندقية قابلة للحجز حالياً.' : 'There are no bookable hotel listings right now.')
                    : sr.nothingFoundSub}
                </p>
              </div>
            )}

            {SECTIONS.map(({ key, label, icon: Icon }) => {
              const items: SearchResultItem[] | SearchCityItem[] = results[key as 'hotels' | 'cities'] || [];
              if (!items?.length) {return null;}
              return (
                <div key={key} style={{ marginBottom: '2.5rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem', marginBottom: '1rem' }}>
                    <div className="vg-feat-icon" style={{ width: '28px', height: '28px' }}><Icon size={12} /></div>
                    <div className="vg-overline" style={{ margin: 0 }}>{label}</div>
                    <div style={{ fontFamily: 'var(--font-space-mono)', fontSize: VG.font.micro, letterSpacing: '0.12em', color: 'var(--vg-text-3)', marginInlineStart: 'auto' }}>
                      {sr.foundTemplate.replace('{count}', String(items.length)).replace('{unit}', arabicResultUnit(items.length))}
                    </div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1px', background: 'var(--vg-border)' }}>
                    {key === 'cities'
                      ? (items as SearchCityItem[]).map((item) => <CityCard key={item.id} city={item} locale={locale} />)
                      : (items as SearchResultItem[]).map((item) => <ResultCard key={item.id} item={item} type={key} locale={locale} sr={sr} />)
                    }
                  </div>
                </div>
              );
            })}
          </>
        )}
      </div>
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={
      <div style={{ minHeight: '100vh', background: 'var(--vg-bg)', display: 'flex', alignItems: 'center', justifyContent: 'center', paddingTop: 'var(--navH)' }}>
        <div style={{ width: '36px', height: '36px', border: '1px solid var(--vg-gold-border)', borderTop: '1px solid var(--vg-gold)', borderRadius: '50%', animation: 'spin 0.9s linear infinite' }} />
        <style>{'@keyframes spin{to{transform:rotate(360deg)}}'}</style>
      </div>
    }>
      <SearchContent />
    </Suspense>
  );
}
