/* ============================================================
   PATH: app/[locale]/page.tsx
   Va Travel — Homepage matching the reference app design exactly
   ============================================================ */
'use client';

import { useEffect, useState, use } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import styles from './page.module.css';
import { formatCurrency } from '@/lib/utils';
import { t } from '@/lib/i18n/translations';
import CounterRow from '@/components/ui/CounterRow';
import { MAX_GUESTS, MAX_ROOMS, clamp, localISO, addDays } from '@/lib/stay';

interface Props {
  params: Promise<{ locale: string }>;
}

const isAr = (locale: string) => locale === 'ar';

/* The home page used to render hard-coded sample content as if it were real:
 * flash deals with invented discounts, hotels that are not in the database
 * (and cannot be booked), made-up testimonials, "live" exchange rates that were
 * constants, and marketing totals ("42K hotels", "8M travelers"). It now shows
 * only what the API returns. */
interface HomeCity {
  id: string;
  name: string;
  country: string;
  thumbnail: string | null;
  images: string[];
  _count?: { hotels: number };
}
interface HomeHotel {
  id: string;
  name: string;
  city: string;
  starRating: number;
  rating: number;
  reviewCount: number;
  pricePerNight: number;
  currency: string;
  thumbnail: string | null;
  images: string[];
  amenities: string[];
}
interface HomeData {
  cities: HomeCity[];
  hotels: HomeHotel[];
  cityTotal: number;
  hotelTotal: number;
  hotelCatalogueOpen: boolean;
}

async function getJson<T>(url: string, signal: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal });
  if (!res.ok) {throw new Error(`HTTP ${res.status}`);}
  return res.json() as Promise<T>;
}

function fmtDate(iso: string, locale: string): string {
  try {
    return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(`${iso}T00:00:00`));
  } catch { return iso; }
}
const openPicker = (e: React.MouseEvent<HTMLInputElement>) => {
  try { e.currentTarget.showPicker?.(); } catch { /* picker already open or unsupported */ }
};

/* Small words the search box needs in every language. */
interface SearchWords {
  chip: string; h1a: string; h1b: string; sub: string;
  checkIn: string; checkOut: string; pick: string; adults: string; rooms: string; done: string;
  plan?: string;
}
const SEARCH_WORDS: Record<string, SearchWords> = {
  en: { chip: 'Trip planning', h1a: 'Where to', h1b: 'next?', sub: 'Explore destinations and plan with Logy.', checkIn: 'Check-in', checkOut: 'Check-out', pick: 'Select date', adults: 'Adults', rooms: 'Rooms', done: 'Done',
    plan: 'Plan this trip' },
  ar: { chip: 'تخطيط الرحلات', h1a: 'إلى أين', h1b: 'تسافر؟', sub: 'استكشف الوجهات وخطط مع Logy.', checkIn: 'الوصول', checkOut: 'المغادرة', pick: 'اختر التاريخ', adults: 'بالغين', rooms: 'غرف', done: 'تم',
    plan: 'خطط هذه الرحلة' },
  fr: { chip: 'Paiement en Pi', h1a: 'Où partir', h1b: 'ensuite ?', sub: 'Cherchez un hôtel et payez en Pi — dans votre langue.', checkIn: 'Arrivée', checkOut: 'Départ', pick: 'Choisir la date', adults: 'Adultes', rooms: 'Chambres', done: 'OK',
  },
  es: { chip: 'Pago con Pi', h1a: '¿A dónde', h1b: 'vamos?', sub: 'Busca tu hotel y paga con Pi, en tu idioma.', checkIn: 'Entrada', checkOut: 'Salida', pick: 'Elegir fecha', adults: 'Adultos', rooms: 'Habitaciones', done: 'Listo',
  },
  de: { chip: 'Zahlung mit Pi', h1a: 'Wohin', h1b: 'geht es?', sub: 'Hotel suchen und mit Pi bezahlen – in deiner Sprache.', checkIn: 'Anreise', checkOut: 'Abreise', pick: 'Datum wählen', adults: 'Erwachsene', rooms: 'Zimmer', done: 'Fertig',
  },
  ru: { chip: 'Оплата в Pi', h1a: 'Куда', h1b: 'поедем?', sub: 'Найдите отель и платите в Pi — на вашем языке.', checkIn: 'Заезд', checkOut: 'Выезд', pick: 'Выберите дату', adults: 'Взрослые', rooms: 'Номера', done: 'Готово',
  },
  zh: { chip: '使用 Pi 支付', h1a: '下一站', h1b: '去哪里？', sub: '搜索酒店，用 Pi 支付——使用你的语言。', checkIn: '入住', checkOut: '退房', pick: '选择日期', adults: '成人', rooms: '客房', done: '完成',
  },
  ja: { chip: 'Piで支払い', h1a: '次は', h1b: 'どこへ？', sub: 'ホテルを探して、Piで支払い。あなたの言語で。', checkIn: 'チェックイン', checkOut: 'チェックアウト', pick: '日付を選択', adults: '大人', rooms: '客室', done: '完了',
  },
};

/** Decorative skyline behind the hero (inline SVG, ~2 KB, no network). The scene is 1200 units
 *  wide so it also looks right on a laptop; colours come from CSS variables, so it works in both
 *  themes. Real destination photos can replace it later. */
const TOWERS = Array.from({ length: 36 }, (_, i) => ({
  x: i * 34 + ((i * 11) % 7),
  w: 22 + ((i * 7) % 3) * 5,
  h: 48 + ((i * 37) % 96),
}));

function HeroArt() {
  const sky = (v: string) => ({ stopColor: `var(${v})` });
  return (
    <div className={styles.heroArt} aria-hidden>
      <svg viewBox="0 0 1200 300" preserveAspectRatio="xMidYMax slice">
        <defs>
          <linearGradient id="heroSky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={sky('--sky-a')} />
            <stop offset=".55" style={sky('--sky-b')} />
            <stop offset="1" style={sky('--sky-c')} />
          </linearGradient>
        </defs>
        <rect width="1200" height="300" fill="url(#heroSky)" />
        <circle cx="840" cy="172" r="52" fill="var(--sky-sun)" opacity=".9" />
        <g fill="var(--sky-sil)">
          <rect x="0" y="230" width="1200" height="80" />
          {TOWERS.map((t, i) => (
            <rect key={i} x={t.x} y={236 - t.h} width={t.w} height={t.h + 6} />
          ))}
          <polygon points="590,34 602,236 578,236" />
        </g>
      </svg>
    </div>
  );
}

export default function HomePage({ params }: Props) {
  const { locale } = use(params);
  const ar = isAr(locale);
  const tr = t(locale);
  const h = tr.home;
  const router = useRouter();
  const w = SEARCH_WORDS[locale] ?? SEARCH_WORDS.en;
  const [data, setData] = useState<HomeData | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([
      getJson<{ cities: HomeCity[]; pagination?: { total?: number } }>('/api/cities?limit=6', controller.signal),
      getJson<{ hotels: HomeHotel[]; pagination?: { total?: number; limit?: number } }>('/api/hotels?limit=4&sortBy=rating', controller.signal),
    ])
      .then(([c, hs]) =>
        setData({
          cities: c.cities ?? [],
          hotels: hs.hotels ?? [],
          cityTotal: c.pagination?.total ?? (c.cities ?? []).length,
          hotelTotal: hs.pagination?.total ?? (hs.hotels ?? []).length,
          hotelCatalogueOpen: hs.pagination?.limit !== 0,
        })
      )
      .catch((err) => {
        if (err?.name !== 'AbortError') {setFailed(true);}
      });
    return () => controller.abort();
  }, []);
  const [query, setQuery] = useState('');
  const [checkIn, setCheckIn] = useState('');
  const [checkOut, setCheckOut] = useState('');
  const [guests, setGuests] = useState(2);
  const [rooms, setRooms] = useState(1);
  const [guestsOpen, setGuestsOpen] = useState(false);
  const today = localISO(new Date());

  const onCheckIn = (v: string) => {
    setCheckIn(v);
    if (checkOut && v && checkOut <= v) { setCheckOut(''); }
  };
  const onGuests = (g: number) => {
    const next = clamp(g, 1, MAX_GUESTS);
    setGuests(next);
    if (rooms > next) { setRooms(next); } // never more rooms than guests
  };
  const onRooms = (r: number) => setRooms(clamp(r, 1, Math.min(MAX_ROOMS, guests)));

  // The card starts a trip, not a hotel search: the catalogue is closed, so a
  // search here would land on an empty list. /plan is where the product is.
  const goPlan = () => {
    const sp = new URLSearchParams();
    if (query.trim()) { sp.set('destination', query.trim()); }
    if (checkIn) { sp.set('start', checkIn); }
    if (checkOut) { sp.set('end', checkOut); }
    sp.set('travellers', String(guests));
    router.push(`/${locale}/plan?${sp.toString()}`);
  };

  return (
    <div className={styles.main} dir={ar ? 'rtl' : 'ltr'}>

      {/* ── Hero ── */}
      <section className={styles.hero}>
        <div className={styles.heroBg} />
        <HeroArt />
        <div className={styles.heroContent}>
          <div className={styles.heroText}>
            <div className={styles.htag}>
              <span>●</span> {w.chip}
            </div>
            <h1 className={styles.heroTitle}>
              {w.h1a} <em>{w.h1b}</em>
            </h1>
            <p className={styles.heroSub}>{w.sub}</p>
          </div>

          {/* Search widget */}
          <div className={styles.sw}>
            <div className={styles.sbody}>
              <label className={styles.sfield}>
                <span aria-hidden>📍</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className={styles.sfieldLbl}>{h.destinationLabel}</div>
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); goPlan(); } }}
                    placeholder={h.destinationPlaceholder}
                    enterKeyHint="search"
                    autoComplete="off"
                    maxLength={100}
                  />
                </div>
              </label>
              <div className={styles.sgrid2} style={{ gridTemplateColumns: '1fr 1fr' }}>
                <label className={styles.sfield} style={{ position: 'relative', minWidth: 0 }}>
                  <span aria-hidden>📅</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className={styles.sfieldLbl}>{w.checkIn}</div>
                    <div style={{ fontSize: '.85rem', color: checkIn ? 'var(--t)' : 'var(--tm)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {checkIn ? fmtDate(checkIn, locale) : w.pick}
                    </div>
                  </div>
                  <input type="date" lang={locale} min={today} value={checkIn} onChange={(e) => onCheckIn(e.target.value)} onClick={openPicker}
                    aria-label={w.checkIn} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0, cursor: 'pointer' }} />
                </label>
                <label className={styles.sfield} style={{ position: 'relative', minWidth: 0 }}>
                  <span aria-hidden>📅</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className={styles.sfieldLbl}>{w.checkOut}</div>
                    <div style={{ fontSize: '.85rem', color: checkOut ? 'var(--t)' : 'var(--tm)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {checkOut ? fmtDate(checkOut, locale) : w.pick}
                    </div>
                  </div>
                  <input type="date" lang={locale} min={addDays(checkIn || today, 1)} value={checkOut} onChange={(e) => setCheckOut(e.target.value)} onClick={openPicker}
                    aria-label={w.checkOut} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0, cursor: 'pointer' }} />
                </label>
              </div>
              <button
                type="button"
                className={styles.sfield}
                onClick={() => setGuestsOpen((o) => !o)}
                aria-expanded={guestsOpen}
                style={{ width: '100%', textAlign: 'start', font: 'inherit', color: 'inherit' }}
              >
                <span aria-hidden>👥</span>
                <div style={{ flex: 1 }}>
                  <div className={styles.sfieldLbl}>{h.guestsLabel}</div>
                  <div style={{ fontSize: '.85rem', color: 'var(--t)' }}>{guests} {locale === 'ar' ? (guests === 1 ? 'بالغ' : guests === 2 ? 'بالغين' : guests <= 10 ? 'بالغين' : 'بالغاً') : w.adults} · {rooms} {locale === 'ar' ? (rooms === 1 ? 'غرفة' : rooms === 2 ? 'غرفتان' : rooms <= 10 ? 'غرف' : 'غرفةً') : w.rooms}</div>
                </div>
                <span aria-hidden style={{ color: 'var(--tm)', transition: '.18s', transform: guestsOpen ? 'rotate(180deg)' : 'none' }}>▾</span>
              </button>
              {guestsOpen && (
                <div style={{ background: 'var(--s2)', borderRadius: 'var(--rM)', padding: '6px 14px 10px' }}>
                  <CounterRow label={w.adults} value={guests} min={1} max={MAX_GUESTS} onChange={onGuests} />
                  <CounterRow label={w.rooms} value={rooms} min={1} max={Math.min(MAX_ROOMS, guests)} onChange={onRooms} />
                  <button
                    type="button"
                    onClick={() => setGuestsOpen(false)}
                    style={{ marginTop: '6px', width: '100%', minHeight: '44px', borderRadius: 'var(--rM)', border: '1px solid var(--bd)', background: 'transparent', color: 'var(--g)', fontWeight: 700, fontFamily: 'inherit', cursor: 'pointer' }}
                  >
                    {w.done}
                  </button>
                </div>
              )}
              <button type="button" className={styles.sbtn} onClick={goPlan}>
                ✨ {w.plan ?? 'Plan this trip'}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ── Destinations (real cities) ── */}
      {/* A city is only a destination when it has a bookable hotel. With none,
          the whole section is left out: a heading over nothing reads as broken. */}
      {(!data || data.cities.length > 0) && (<>
      <div className={styles.sh}>
        <div className={styles.st}>🌍 {h.popularDestinations}</div>
        <Link href={`/${locale}/cities`} className={styles.sl}>{h.viewAll}</Link>
      </div>
      <div className={styles.dg}>
        {!data && !failed && Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className={styles.dc} aria-hidden style={{ background: 'var(--s2)' }} />
        ))}
        {data?.cities.map((city) => {
          const img = city.thumbnail || city.images?.[0];
          return (
            <Link key={city.id} href={`/${locale}/hotels?city=${encodeURIComponent(city.name)}`} className={styles.dc}>
              {img && <Image src={img} alt={city.name} fill sizes="(max-width: 768px) 50vw, 300px" loading="lazy" />}
              <div className={styles.di}>
                <div className={styles.dn}>{city.name}</div>
                <div className={styles.dc2}>{city.country}</div>
                {city._count && <div className={styles.dp}>{city._count.hotels} {h.statHotels}</div>}
              </div>
            </Link>
          );
        })}
        {failed && <p style={{ gridColumn: '1 / -1', color: 'var(--td)', fontSize: '.85rem' }}>{ar ? 'تعذّر تحميل الوجهات. حاول مرة أخرى.' : 'Could not load destinations. Please try again.'}</p>}
      </div>
      </>)}

      {/* ── Hotels ── */}
      {/* Say nothing until the catalogue has answered: "not open" is a fact
          from the server, not something to assume while loading or after a
          failed request. */}
      {!data ? null : !data.hotelCatalogueOpen ? (
        <p role="status" aria-live="polite" style={{ padding: '18px', margin: '0 auto', maxWidth: '1100px', textAlign: 'center', color: 'var(--td)', fontSize: '.85rem' }}>
            {ar ? 'قوائم الفنادق والحجوزات غير متاحة حالياً.' : 'Hotel listings and bookings are not open yet.'}
        </p>
      ) : (
        <div className={styles.sh}>
          <div className={styles.st}>🏆 {h.topHotels}</div>
          <Link href={`/${locale}/hotels`} className={styles.sl}>{h.viewAll}</Link>
        </div>
      )}
      <div className={styles.hs}>
        {!data && !failed && Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className={styles.hc} aria-hidden style={{ height: 300, background: 'var(--s2)' }} />
        ))}
        {data?.hotels.map((hotel) => {
          const img = hotel.thumbnail || hotel.images?.[0];
          return (
            <div key={hotel.id} className={styles.hc}>
              <Link
                href={`/${locale}/hotels/${hotel.id}`}
                className={styles.hcImgWrap}
                // The link's name is the hotel it opens. Without this the card's
                // image link had no name at all whenever the hotel had no
                // picture - the <Image alt> was the only text in it, and a row
                // with no thumbnail renders an empty anchor (axe `link-name`,
                // serious, on the home page: run 52857420618).
                aria-label={hotel.name}
                style={{ display: 'block', background: 'var(--s2)' }}
              >
                {img && <Image className={styles.hcImg} src={img} alt={hotel.name} fill sizes="290px" loading="lazy" />}
              </Link>
              <div className={styles.hbody}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                  <div>
                    <div className={styles.hname}>{hotel.name}</div>
                    <div className={styles.hstars} role="img" aria-label={tr.hotelDetail.starRatingTemplate.replace('{count}', String(hotel.starRating || 0))}>
                      <span aria-hidden>{'★'.repeat(Math.max(0, Math.min(5, hotel.starRating)))}</span>
                    </div>
                    <div className={styles.hloc}>📍 {hotel.city}</div>
                  </div>
                  <div style={{ textAlign: 'end' }}>
                    <div className={styles.hprice}>{formatCurrency(hotel.pricePerNight, hotel.currency)}<span style={{ fontSize: '.53rem' }}>{h.perNight}</span></div>
                  </div>
                </div>
                {hotel.amenities?.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, margin: '8px 0 5px' }}>
                    {hotel.amenities.slice(0, 3).map((tag) => (
                      <span key={tag} className={styles.b} style={{ background: 'var(--s2)', color: 'var(--td)' }}>{tag}</span>
                    ))}
                  </div>
                )}
                <div className={styles.hf}>
                  <div className={styles.hscore}>{hotel.reviewCount > 0 ? `⭐ ${hotel.rating.toFixed(1)}` : ''}</div>
                  <Link href={`/${locale}/hotels/${hotel.id}`} className={styles.bookBtn}>{h.bookNow}</Link>
                </div>
              </div>
            </div>
          );
        })}
        {failed && <p style={{ color: 'var(--td)', fontSize: '.85rem' }}>{ar ? 'تعذّر تحميل الفنادق. حاول مرة أخرى.' : 'Could not load hotels. Please try again.'}</p>}
      </div>

      {/* The "Exclusive AI Features" cards were removed: the AI endpoint only
          plans trips, so every card answered with a refusal. The AI chat page
          (/[locale]/ai), reached from the hero's "Search with AI" button, is
          where the assistant actually works. */}

    </div>
  );
}
