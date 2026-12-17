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
import { AIFeatureCards } from '@/components/sections/ai-feature-cards';
import { formatCurrency } from '@/lib/utils';
import { t } from '@/lib/i18n/translations';
import CounterRow from '@/components/ui/CounterRow';
import { MAX_GUESTS, MAX_ROOMS, clamp, localISO, addDays, stayQuery } from '@/lib/stay';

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

/* Small words the search box needs in every language, plus the question that the
 * "Search with AI" button sends to the assistant. */
interface SearchWords {
  chip: string; h1a: string; h1b: string; sub: string;
  checkIn: string; checkOut: string; pick: string; adults: string; rooms: string; done: string;
  ai: (dest: string, dates: string, guests: number, rooms: number) => string;
}
const SEARCH_WORDS: Record<string, SearchWords> = {
  en: { chip: 'Trip planning', h1a: 'Where to', h1b: 'next?', sub: 'Explore destinations and plan with Logy. Hotel bookings are not open yet.', checkIn: 'Check-in', checkOut: 'Check-out', pick: 'Select date', adults: 'Adults', rooms: 'Rooms', done: 'Done',
    ai: (d, dt, g, r) => d ? `Plan a trip to ${d}${dt} for ${g} guests, ${r} room(s). Suggest destinations and activities, not live hotel availability.` : `Suggest trip ideas and destinations${dt} for ${g} guests, ${r} room(s). Do not claim live hotel availability.` },
  ar: { chip: 'تخطيط الرحلات', h1a: 'إلى أين', h1b: 'تسافر؟', sub: 'استكشف الوجهات وخطط مع Logy. حجوزات الفنادق غير متاحة حالياً.', checkIn: 'الوصول', checkOut: 'المغادرة', pick: 'اختر التاريخ', adults: 'بالغين', rooms: 'غرف', done: 'تم',
    ai: (d, dt, g, r) => d ? `خطط لي رحلة إلى ${d}${dt} لعدد ${g} أفراد و${r} غرفة. اقترح وجهات وأنشطة، ولا تدّعِ توفر فنادق لحظياً.` : `اقترح أفكاراً ووجهات للرحلة${dt} لعدد ${g} أفراد و${r} غرفة. لا تدّعِ توفر فنادق لحظياً.` },
  fr: { chip: 'Paiement en Pi', h1a: 'Où partir', h1b: 'ensuite ?', sub: 'Cherchez un hôtel et payez en Pi — dans votre langue.', checkIn: 'Arrivée', checkOut: 'Départ', pick: 'Choisir la date', adults: 'Adultes', rooms: 'Chambres', done: 'OK',
    ai: (d, dt, g, r) => d ? `Planifie un voyage à ${d}${dt} pour ${g} personnes, ${r} chambre(s). Propose les meilleurs hôtels et activités.` : `Propose les meilleures destinations et hôtels${dt} pour ${g} personnes, ${r} chambre(s).` },
  es: { chip: 'Pago con Pi', h1a: '¿A dónde', h1b: 'vamos?', sub: 'Busca tu hotel y paga con Pi, en tu idioma.', checkIn: 'Entrada', checkOut: 'Salida', pick: 'Elegir fecha', adults: 'Adultos', rooms: 'Habitaciones', done: 'Listo',
    ai: (d, dt, g, r) => d ? `Planifica un viaje a ${d}${dt} para ${g} personas, ${r} habitación(es). Sugiere los mejores hoteles y actividades.` : `Sugiere los mejores destinos y hoteles${dt} para ${g} personas, ${r} habitación(es).` },
  de: { chip: 'Zahlung mit Pi', h1a: 'Wohin', h1b: 'geht es?', sub: 'Hotel suchen und mit Pi bezahlen – in deiner Sprache.', checkIn: 'Anreise', checkOut: 'Abreise', pick: 'Datum wählen', adults: 'Erwachsene', rooms: 'Zimmer', done: 'Fertig',
    ai: (d, dt, g, r) => d ? `Plane eine Reise nach ${d}${dt} für ${g} Personen, ${r} Zimmer. Empfiehl die besten Hotels und Aktivitäten.` : `Empfiehl die besten Reiseziele und Hotels${dt} für ${g} Personen, ${r} Zimmer.` },
  ru: { chip: 'Оплата в Pi', h1a: 'Куда', h1b: 'поедем?', sub: 'Найдите отель и платите в Pi — на вашем языке.', checkIn: 'Заезд', checkOut: 'Выезд', pick: 'Выберите дату', adults: 'Взрослые', rooms: 'Номера', done: 'Готово',
    ai: (d, dt, g, r) => d ? `Спланируй поездку в ${d}${dt} для ${g} гостей, номеров: ${r}. Предложи лучшие отели и занятия.` : `Предложи лучшие направления и отели${dt} для ${g} гостей, номеров: ${r}.` },
  zh: { chip: '使用 Pi 支付', h1a: '下一站', h1b: '去哪里？', sub: '搜索酒店，用 Pi 支付——使用你的语言。', checkIn: '入住', checkOut: '退房', pick: '选择日期', adults: '成人', rooms: '客房', done: '完成',
    ai: (d, dt, g, r) => d ? `为${g}位客人、${r}间客房规划前往${d}的旅行${dt}。推荐最好的酒店和活动。` : `为${g}位客人、${r}间客房推荐最佳目的地和酒店${dt}。` },
  ja: { chip: 'Piで支払い', h1a: '次は', h1b: 'どこへ？', sub: 'ホテルを探して、Piで支払い。あなたの言語で。', checkIn: 'チェックイン', checkOut: 'チェックアウト', pick: '日付を選択', adults: '大人', rooms: '客室', done: '完了',
    ai: (d, dt, g, r) => d ? `${g}名・${r}部屋で${d}への旅行${dt}を計画してください。おすすめのホテルとアクティビティを教えてください。` : `${g}名・${r}部屋におすすめの目的地とホテル${dt}を教えてください。` },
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

  const goHotels = () => {
    const sp = new URLSearchParams(stayQuery({ checkIn, checkOut, guests, rooms }));
    if (query.trim()) { sp.set('q', query.trim()); }
    router.push(`/${locale}/hotels?${sp.toString()}`);
  };
  const goAI = () => {
    const dates = checkIn && checkOut ? ` (${checkIn} → ${checkOut})` : '';
    router.push(`/${locale}/ai?q=${encodeURIComponent(w.ai(query.trim(), dates, guests, rooms))}`);
  };

  // Only Hotels exists today; the other tabs are announced, not clickable.
  const TABS = [
    { id: 'hotels', icon: '🏨', label: h.tabHotels, soon: false },
    { id: 'flights', icon: '✈️', label: h.tabFlights, soon: true },
    { id: 'pkgs', icon: '🎁', label: h.tabPackages, soon: true },
    { id: 'visa', icon: '🛂', label: h.tabVisa, soon: true },
  ];

  return (
    <main className={styles.main} dir={ar ? 'rtl' : 'ltr'}>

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
            <div className={styles.stabs} role="tablist">
              {TABS.map((tItem) => (
                <button
                  key={tItem.id}
                  type="button"
                  role="tab"
                  aria-selected={!tItem.soon}
                  disabled={tItem.soon}
                  aria-disabled={tItem.soon}
                  className={`${styles.stab} ${!tItem.soon ? styles.on : ''}`}
                  style={{
                    flex: '1 1 0', minWidth: 0, minHeight: '54px', padding: '8px 4px',
                    display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '3px',
                    ...(tItem.soon ? { opacity: 0.55, cursor: 'not-allowed' } : {}),
                  }}
                >
                  <span>{tItem.icon} {tItem.label}</span>
                  {tItem.soon && <span className={styles.soonBadge}>{h.soon}</span>}
                </button>
              ))}
            </div>
            <div className={styles.sbody}>
              <label className={styles.sfield}>
                <span aria-hidden>📍</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className={styles.sfieldLbl}>{h.destinationLabel}</div>
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); goHotels(); } }}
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
                  <div style={{ fontSize: '.85rem', color: 'var(--t)' }}>{guests} {locale === 'ar' ? (guests === 1 ? 'بالغ' : guests === 2 ? 'بالغان' : guests <= 10 ? 'بالغين' : 'بالغاً') : w.adults} · {rooms} {locale === 'ar' ? (rooms === 1 ? 'غرفة' : rooms === 2 ? 'غرفتان' : rooms <= 10 ? 'غرف' : 'غرفةً') : w.rooms}</div>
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
              <button type="button" className={styles.sbtn} onClick={goHotels}>
                🔍 {tr.hero.search}
              </button>
              <button
                type="button"
                className={styles.sbtn}
                onClick={goAI}
                style={{ background: 'transparent', color: 'var(--g)', border: '1px solid var(--g)' }}
              >
                ✨ {h.searchBtn}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ── Destinations (real cities) ── */}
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

      {/* ── Hotels ── */}
      {data?.hotelCatalogueOpen !== true ? (
        <div role="status" aria-live="polite" className={styles.sh}>
          <div className={styles.st}>
            {ar ? 'قوائم الفنادق والحجوزات غير متاحة حالياً.' : 'Hotel listings and bookings are not open yet.'}
          </div>
        </div>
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
              <Link href={`/${locale}/hotels/${hotel.id}`} className={styles.hcImgWrap} style={{ display: 'block', background: 'var(--s2)' }}>
                {img && <Image className={styles.hcImg} src={img} alt={hotel.name} fill sizes="290px" loading="lazy" />}
              </Link>
              <div className={styles.hbody}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                  <div>
                    <div className={styles.hname}>{hotel.name}</div>
                    <div className={styles.hstars}>{'★'.repeat(Math.max(0, Math.min(5, hotel.starRating)))}</div>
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

      {/* ── AI Features ── */}
      <div className={styles.sh}>
        <div className={styles.st}>🚀 {h.aiFeatures}</div>
      </div>
      <AIFeatureCards locale={locale} />

    </main>
  );
}
