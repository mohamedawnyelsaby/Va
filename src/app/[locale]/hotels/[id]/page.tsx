// PATH: src/app/[locale]/hotels/[id]/page.tsx
// FIX: Guests / Rooms were <input type=number> with `parseInt(v) || 1`, so clearing the
//      field snapped it back to 1 and typing appended digits ("1" + "3" = 13). They are now
//      +/- steppers, clamped, and tied to the selected room's capacity.
// FIX: Room cards are now a keyboard-accessible radio group showing beds / size / capacity.
// FIX: "today" used toISOString() (UTC) -> wrong date after midnight in UTC+ timezones.
// FIX: Hero image filter now uses CSS variable --vg-hero-filter
//      → brightness(0.58) in light mode, brightness(0.50) in dark mode (via globals.css)
// FIX: Thumbnail strip image filter also uses CSS variable
'use client';
import { useEffect, useState, useCallback } from 'react';
import { MAX_GUESTS, MAX_ROOMS, clamp, localISO, addDays, parseStayParams } from '@/lib/stay';
import { useParams, useRouter } from 'next/navigation';
import { useToast } from '@/components/ui/use-toast';
import { MapPin, Star, Heart, Share2, Calendar, CalendarCheck, CalendarDays, Users, BedDouble, Lock, ShieldCheck, Camera } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { formatCurrency, toPiDisplay } from '@/lib/utils';
import { computeHotelQuote, countNights, roundPi } from '@/lib/pricing';
import { ListingMedia } from '@/components/ui/ListingMedia';
import { VG, inputBase, inputFocus, inputBlur, monoLabel } from '@/lib/tokens';
import { ImageLightbox, useImageLightbox } from '@/components/ui/ImageLightbox';
import { ReviewModal } from '@/components/ui/ReviewModal';
import { Breadcrumb } from '@/components/ui/Breadcrumb';
import { RecentlyViewed } from '@/components/ui/RecentlyViewed';
import { addToRecentlyViewed } from '@/components/ui/Breadcrumb';
import { useFavorite } from '@/hooks/use-favorite';
import { AmenityGrid } from '@/components/hotel/AmenityGrid';
import { ReviewsSection } from '@/components/ui/ReviewsSection';

function Spinner() {
  return (
    <div style={{ minHeight: '100vh', background: 'var(--vg-bg)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ textAlign: 'center' }}>
        <div style={{ width: '40px', height: '40px', border: '1px solid var(--vg-gold-border)', borderTop: '1px solid var(--vg-gold)', borderRadius: '50%', animation: 'spin 1s linear infinite', margin: '0 auto 1rem' }} />
        <div style={{ ...monoLabel, letterSpacing: VG.tracking.wide, textAlign: 'center' }}>Loading Hotel</div>
      </div>
      <style>{'@keyframes spin { to { transform: rotate(360deg); } }'}</style>
    </div>
  );
}

/** "Fri, 24 Oct → Sun, 26 Oct" in the page language. Parsed as local dates so
 *  the day can't shift by a timezone offset. */
function formatStay(checkIn: string, checkOut: string, locale: string): string {
  const fmt = (iso: string) => {
    const d = new Date(`${iso}T00:00:00`);
    if (Number.isNaN(d.getTime())) {return iso;}
    try {
      return d.toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' });
    } catch {
      return d.toLocaleDateString('en', { weekday: 'short', day: 'numeric', month: 'short' });
    }
  };
  return `${fmt(checkIn)} → ${fmt(checkOut)}`;
}

interface RoomType {
  type: string;
  description?: string;
  price: number;
  beds?: number;
  size?: string;
  guests?: number; // max guests per room
}

/* ── The amount the visitor will actually pay, in π ─────────────────────────
   The charge is roundPi(total x rate) — up to 7 decimals, exactly as
   /api/payments/pi/create computes it. That can carry fractions of a cent
   (1,382.304), and π is only ever shown to 2 decimals, so rounding to the
   nearest cent could put a number on screen that is SMALLER than the charge.
   These round UP instead: the figure shown is never below the amount taken, so
   the user can never be charged more than they were shown. Display only — the
   amount charged is untouched.
   Scoped to the lines that carry the amount paid (the total, the Book Now
   button, the mobile CTA, and the breakdown that has to add up to it). */
function ceilPi2(amount: number, currency?: string): number | null {
  const pi = toPiDisplay(amount, currency);
  if (pi === null) {return null;}
  // -1e-9 keeps an exact 2-decimal amount from being pushed up a cent by float noise.
  return Math.ceil(roundPi(pi) * 100 - 1e-9) / 100;
}

function formatPiExact(value: number | null): string {
  if (value === null) {return 'π —';}
  return `π ${new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value)}`;
}

/** +/- counter: big tap targets, no typing, always inside [min, max]. */
function Stepper({ label, icon, value, min, max, onChange }: {
  label: string; icon: React.ReactNode; value: number; min: number; max: number; onChange: (n: number) => void;
}) {
  const btn: React.CSSProperties = {
    width: '44px', height: '44px', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
    background: 'var(--vg-bg-surface)', border: 'none', color: 'var(--vg-gold)', fontSize: '1.3rem', lineHeight: 1, cursor: 'pointer',
  };
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ ...monoLabel, display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.5rem' }}>
        {icon} {label}
      </div>
      <div style={{ display: 'flex', alignItems: 'stretch', border: '1px solid var(--vg-border)', background: 'var(--vg-bg-surface)' }}>
        <button type="button" aria-label={`Decrease ${label}`} disabled={value <= min}
          onClick={() => onChange(value - 1)} style={{ ...btn, opacity: value <= min ? 0.35 : 1, cursor: value <= min ? 'not-allowed' : 'pointer' }}>−</button>
        <div aria-live="polite" aria-label={`${label}: ${value}`}
          style={{ flex: 1, minWidth: '2rem', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'var(--font-dm-sans)', fontSize: '1rem', color: 'var(--vg-text)' }}>
          {value}
        </div>
        <button type="button" aria-label={`Increase ${label}`} disabled={value >= max}
          onClick={() => onChange(value + 1)} style={{ ...btn, opacity: value >= max ? 0.35 : 1, cursor: value >= max ? 'not-allowed' : 'pointer' }}>+</button>
      </div>
    </div>
  );
}

interface HotelReview {
  id: string;
  user?: { name?: string };
  rating: number;
  title?: string | null;
  comment: string;
  createdAt: string;
}

interface HotelDetail {
  id: string;
  name: string;
  description: string;
  city: string;
  country: string;
  currency: string;
  pricePerNight: number;
  amenities: string[];
  images: string[];
  thumbnail?: string | null;
  rating: number;
  reviewCount: number;
  starRating: number;
  roomTypes?: RoomType[];
  reviews?: HotelReview[];
  cityRelation?: { name: string; country: string };
}

export default function HotelDetailPage() {
  const params = useParams();
  const router = useRouter();
  const { toast } = useToast();
  const locale = (params.locale as string) || 'en';

  const [hotel,        setHotel]        = useState<HotelDetail | null>(null);
  const [loading,      setLoading]      = useState(true);
  const [catalogueClosed, setCatalogueClosed] = useState(false);
  const [selectedRoom, setSelectedRoom] = useState<RoomType | null>(null);
  const [reviewOpen,   setReviewOpen]   = useState(false);
  const [reviewsKey, setReviewsKey] = useState(0);
  const { isFavorited: isFav, toggle: toggleFavorite, pending: favPending } = useFavorite(hotel?.id, 'hotel');
  const [bookingData,  setBookingData]  = useState({ checkIn: '', checkOut: '', guests: 1, rooms: 1 });

  // Capacity rules: every room holds `capacity` guests, so guests <= capacity x rooms.
  const capacity   = Math.max(1, selectedRoom?.guests ?? 2);
  const minRooms   = clamp(Math.ceil(bookingData.guests / capacity), 1, MAX_ROOMS);
  const maxGuests  = Math.min(MAX_GUESTS, capacity * MAX_ROOMS);

  const setGuests = (g: number) =>
    setBookingData(b => {
      const guests = clamp(g, 1, maxGuests);
      const rooms  = clamp(Math.max(b.rooms, Math.ceil(guests / capacity)), 1, MAX_ROOMS); // add a room when needed
      return { ...b, guests, rooms };
    });
  const setRooms = (r: number) =>
    setBookingData(b => {
      const rooms  = clamp(r, clamp(Math.ceil(b.guests / capacity), 1, MAX_ROOMS), MAX_ROOMS);
      return { ...b, rooms };
    });
  const chooseRoom = (room: RoomType) => {
    const cap = Math.max(1, room.guests ?? 2);
    setSelectedRoom(room);
    setBookingData(b => {
      const guests = Math.min(b.guests, Math.min(MAX_GUESTS, cap * MAX_ROOMS));
      const rooms  = clamp(Math.max(b.rooms, Math.ceil(guests / cap)), 1, MAX_ROOMS);
      return { ...b, guests, rooms };
    });
  };
  const setCheckIn = (v: string) =>
    setBookingData(b => ({ ...b, checkIn: v, checkOut: b.checkOut && v && b.checkOut <= v ? '' : b.checkOut }));

  const lightbox = useImageLightbox([]);

  // Is the booking card on screen? (drives the mobile sticky CTA)
  const [bookingCardVisible, setBookingCardVisible] = useState(false);
  useEffect(() => {
    const el = document.getElementById('booking-card');
    if (!el || typeof IntersectionObserver === 'undefined') {return;}
    const io = new IntersectionObserver(([entry]) => setBookingCardVisible(entry.isIntersecting), { threshold: 0.15 });
    io.observe(el);
    return () => io.disconnect();
  }, [loading, hotel?.id]);

  const scrollToBooking = () =>
    document.getElementById('booking-card')?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  const fetchHotel = useCallback(async () => {
    try {
      const catalogueRes = await fetch('/api/hotels?limit=1');
      if (!catalogueRes.ok) {throw new Error('Catalogue status unavailable');}
      const catalogue = await catalogueRes.json();
      if (catalogue.pagination?.limit === 0) {
        setCatalogueClosed(true);
        return;
      }

      const res = await fetch(`/api/hotels/${params.id}`);
      if (!res.ok) {throw new Error('Hotel not found');}
      const data = await res.json();
      setHotel(data);
      if (data.roomTypes?.length > 0) {setSelectedRoom(data.roomTypes[0]);}
      // Dates / guests / rooms chosen on the home page or hotel list arrive in the URL.
      const stay = parseStayParams(window.location.search);
      const cap = Math.max(1, data.roomTypes?.[0]?.guests ?? 2);
      setBookingData(b => {
        const guests = clamp(stay.guests ?? b.guests, 1, Math.min(MAX_GUESTS, cap * MAX_ROOMS));
        const rooms = clamp(Math.max(stay.rooms ?? b.rooms, Math.ceil(guests / cap)), 1, MAX_ROOMS);
        return { ...b, checkIn: stay.checkIn || b.checkIn, checkOut: stay.checkOut || b.checkOut, guests, rooms };
      });
      addToRecentlyViewed({
        id: data.id, type: 'hotel', name: data.name, thumbnail: data.thumbnail,
        price: data.pricePerNight, currency: data.currency, rating: data.rating,
        city: data.cityRelation?.name || data.city,
      });
    } catch {
      toast({ title: 'Error', description: 'Failed to load hotel', variant: 'destructive' });
    } finally { setLoading(false); }
  }, [params.id, toast]);

  useEffect(() => { fetchHotel(); }, [fetchHotel]);

  const toggleFav = async () => {
    if (!hotel) {return;}
    const result = await toggleFavorite();
    if (result.requiresAuth) {
      toast({ title: 'Sign in to save favorites', variant: 'default' });
      return;
    }
    if (!result.ok) {
      toast({ title: 'Something went wrong', variant: 'destructive' });
      return;
    }
    toast({ title: result.favorited ? 'Saved to favorites' : 'Removed from favorites', variant: result.favorited ? 'success' : 'default' });
  };

  const handleShare = () => {
    navigator.share?.({ title: hotel?.name, url: window.location.href }).catch(() => {
      navigator.clipboard?.writeText(window.location.href);
      toast({ title: 'Link copied!' });
    });
  };

  const handleBooking = () => {
    if (!hotel) {return;}
    if (!bookingData.checkIn || !bookingData.checkOut) {
      toast({ title: 'Required', description: 'Please select dates', variant: 'destructive' }); return;
    }
    const q = new URLSearchParams({
      itemId: hotel.id, itemType: 'Hotel',
      roomType: selectedRoom?.type || 'Standard',
      checkIn: bookingData.checkIn, checkOut: bookingData.checkOut,
      guests: bookingData.guests.toString(), rooms: bookingData.rooms.toString(),
    });
    router.push(`/${locale}/booking?${q}`);
  };

  const today  = localISO(new Date());

  // ── PRICE: ONE calculation, made by the pricing module the server charges with ──
  // This page used to price the stay itself (`subtotal * 1.1`) while
  // /api/bookings charged computeHotelTotal() — two calculations of the same
  // number, so what was shown could differ from what was taken. Now the page
  // asks src/lib/pricing.ts, with the same inputs the booking request carries:
  // the room type is resolved from the catalogue row (not from the card's
  // price), and the total is whatever computeHotelTotal() says. Nothing is
  // added up here.
  const stayNights =
    bookingData.checkIn && bookingData.checkOut && bookingData.checkOut > bookingData.checkIn
      ? countNights(new Date(bookingData.checkIn), new Date(bookingData.checkOut))
      : 0;
  const quote = (() => {
    if (!hotel || stayNights < 1) {return null;}
    try {
      return computeHotelQuote({
        hotel: { pricePerNight: hotel.pricePerNight, roomTypes: hotel.roomTypes ?? [] },
        // Same value handleBooking() sends to /booking and /api/bookings.
        roomType: selectedRoom?.type || 'Standard',
        nights: stayNights,
        rooms: bookingData.rooms,
      });
    } catch {
      // A room that isn't in the catalogue (or has no price) is not priced:
      // showing no total is right, showing a guessed one is not.
      return null;
    }
  })();

  const nights        = quote?.nights ?? 0;
  const pricePerNight = quote?.nightlyPrice ?? selectedRoom?.price ?? hotel?.pricePerNight ?? 0;

  // The card's three π figures, all rounded the same way so the lines add up to
  // the total exactly: the total is never below the charge, and the fee line is
  // the difference, not a separately rounded number.
  const piSubtotal = quote ? ceilPi2(quote.subtotal, hotel?.currency) : null;
  const piTotal    = quote ? ceilPi2(quote.total, hotel?.currency) : null;
  const piFee      = piSubtotal !== null && piTotal !== null
    ? Math.round((piTotal - piSubtotal) * 100) / 100
    : null;

  if (loading) {return <Spinner />;}
  if (catalogueClosed) {return (
    <main dir={locale === 'ar' ? 'rtl' : 'ltr'} style={{ minHeight: '100vh', background: 'var(--vg-bg)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '6rem 1.5rem 2rem', textAlign: 'center' }}>
      <div role="status" aria-live="polite" style={{ maxWidth: '520px' }}>
        <h1 style={{ fontFamily: 'var(--font-cormorant)', fontSize: '2rem', fontWeight: 300, color: 'var(--vg-text)', marginBottom: '1rem' }}>
          {locale === 'ar' ? 'حجوزات الفنادق غير متاحة بعد' : 'Hotel bookings are not open yet'}
        </h1>
        <p style={{ color: 'var(--vg-text-2)', lineHeight: 1.7, marginBottom: '1.5rem' }}>
          {locale === 'ar' ? 'لا توجد حالياً قوائم فندقية قابلة للحجز.' : 'There are no bookable hotel listings right now.'}
        </p>
        <Link href={`/${locale}/hotels`} className="vg-btn-outline" style={{ textDecoration: 'none' }}>
          {locale === 'ar' ? 'العودة إلى الفنادق' : 'Back to hotels'}
        </Link>
      </div>
    </main>
  );}
  if (!hotel) {return (
    <div style={{ minHeight: '100vh', background: 'var(--vg-bg)', display: 'flex', alignItems: 'center', justifyContent: 'center', paddingTop: '60px' }}>
      <div style={{ textAlign: 'center' }}>
        <div style={{ fontFamily: 'var(--font-cormorant)', fontSize: '3rem', color: 'var(--vg-text-3)', marginBottom: '1rem' }}>Hotel Not Found</div>
        <Link href={`/${locale}/hotels`} className="vg-btn-outline" style={{ textDecoration: 'none' }}>← Back to Hotels</Link>
      </div>
    </div>
  );}

  const images = hotel.images?.length > 0 ? hotel.images : [hotel.thumbnail].filter((img): img is string => Boolean(img));
  const hasPhotos = images.length > 0;
  // Over the photo the title sits on a dark scrim (light text); over the empty
  // state it sits on the page surface, so it uses the theme's own text colours.
  const onMedia      = hasPhotos ? '#F2EEE6' : 'var(--vg-text)';
  const onMediaMuted = hasPhotos ? 'rgba(242,238,230,0.92)' : 'var(--vg-text-2)';
  const onMediaFaint = hasPhotos ? 'rgba(242,238,230,0.78)' : 'var(--vg-text-3)';
  const onMediaGold  = hasPhotos ? '#F5C84C' : 'var(--vg-gold)';

  return (
    <div className="hotel-detail-page" style={{ minHeight: '100vh', background: 'var(--vg-bg)', paddingTop: '60px' }}>

      {lightbox.open && (
        <ImageLightbox images={images} initialIndex={lightbox.index} alt={hotel.name} onClose={lightbox.close} />
      )}

      <ReviewModal isOpen={reviewOpen} onClose={() => { setReviewOpen(false); setReviewsKey((k) => k + 1); }} itemId={hotel.id} itemName={hotel.name} itemType="hotel" />

      {/* Back nav + Breadcrumb */}
      <div style={{ padding: `1rem ${VG.section.x}`, borderBottom: '1px solid var(--vg-border)', background: 'var(--vg-bg-surface)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
        <Breadcrumb locale={locale} items={[
          { label: 'Hotels',  href: `/${locale}/hotels` },
          { label: hotel.cityRelation?.name || hotel.city || 'City', href: `/${locale}/hotels?city=${hotel.cityRelation?.name || hotel.city}` },
          { label: hotel.name },
        ]} />
        <button onClick={handleShare} style={{ background: 'none', border: '1px solid var(--vg-border)', padding: '0.35rem 0.7rem', cursor: 'pointer', color: 'var(--vg-text-3)', display: 'flex', alignItems: 'center', gap: '0.4rem', fontFamily: 'var(--font-space-mono)', fontSize: VG.font.micro, letterSpacing: '0.15em', textTransform: 'uppercase', transition: 'color 0.2s, border-color 0.2s' }}
          onMouseEnter={e => { (e.currentTarget as HTMLElement).style.color = 'var(--vg-gold)'; (e.currentTarget as HTMLElement).style.borderColor = 'var(--vg-gold-border)'; }}
          onMouseLeave={e => { (e.currentTarget as HTMLElement).style.color = 'var(--vg-text-3)'; (e.currentTarget as HTMLElement).style.borderColor = 'var(--vg-border)'; }}
        >
          <Share2 size={11} /> Share
        </button>
      </div>

      {/* Gallery — FIX: uses CSS variable --vg-hero-filter for light/dark mode */}
      <div style={{ position: 'relative', height: hasPhotos ? 'clamp(280px,50vw,520px)' : 'auto', overflow: 'hidden', cursor: hasPhotos ? 'pointer' : 'default' }}
        onClick={() => { if (hasPhotos) { lightbox.openAt(0); } }}
        title={hasPhotos ? 'Click to view gallery' : undefined}>

        {/* The hotel's own photo, or a designed placeholder, never a stock photo of another property. */}
        <div style={hasPhotos ? { position: 'absolute', inset: 0 } : { position: 'relative', height: '200px' }}>
          <ListingMedia src={images[0] ?? null} alt={hotel.name} variant="hero" priority
            imageStyle={{ objectFit: 'cover', filter: 'var(--vg-hero-filter, brightness(0.55) saturate(0.65))' }} />
        </div>
        {hasPhotos && (
          <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(to top, rgba(3,2,10,0.9) 0%, rgba(3,2,10,0.5) 38%, transparent 68%)' }} />
        )}

        {/* Thumbnail strip */}
        {images.length > 1 && (
          <div className="hotel-thumbs" style={{ position: 'absolute', bottom: '1rem', insetInlineEnd: '1rem', display: 'flex', gap: '0.35rem', zIndex: 3 }}>
            {images.slice(1, 4).map((img: string, i: number) => (
              <div
                key={i}
                onClick={e => { e.stopPropagation(); lightbox.openAt(i + 1); }}
                style={{ width: '52px', height: '38px', border: '1px solid rgba(242,238,230,0.3)', overflow: 'hidden', position: 'relative', cursor: 'pointer', transition: 'border-color 0.2s' }}
                onMouseEnter={e => (e.currentTarget as HTMLElement).style.borderColor = 'var(--vg-gold)'}
                onMouseLeave={e => (e.currentTarget as HTMLElement).style.borderColor = 'rgba(242,238,230,0.3)'}
              >
                {/* FIX: thumbnail strip uses slightly lighter filter in light mode */}
                <Image src={img} alt={`Image ${i + 2}`} fill
                  style={{ objectFit: 'cover', filter: 'var(--vg-thumb-filter, brightness(0.60) saturate(0.65))' }} sizes="52px" />
                {i === 2 && images.length > 4 && (
                  <div style={{ position: 'absolute', inset: 0, background: 'rgba(3,2,10,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontFamily: 'var(--font-space-mono)', fontSize: '0.5rem' }}>
                    +{images.length - 4}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Top-corner actions: photo count + favorite (no longer collide with the title block) */}
        <div style={{ position: 'absolute', top: '1rem', insetInlineEnd: '1rem', zIndex: 3, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          {hasPhotos && (
            <div style={{ background: 'rgba(3,2,10,0.65)', border: '1px solid var(--vg-gold-border)', padding: '0 1rem', fontFamily: 'var(--font-space-mono)', fontSize: VG.font.micro, color: '#F5C84C', letterSpacing: '0.15em', textTransform: 'uppercase', minHeight: '44px', display: 'flex', alignItems: 'center', gap: '0.4rem', borderRadius: '22px' }}>
              <Camera size={12} aria-hidden /> {images.length}
            </div>
          )}
          <button onClick={e => { e.stopPropagation(); toggleFav(); }}
              disabled={favPending}
              aria-label={isFav ? 'Remove from favorites' : 'Add to favorites'}
              style={{ width: '44px', height: '44px', borderRadius: '50%', background: 'rgba(3,2,10,0.7)', border: '1px solid var(--vg-gold-border)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: isFav ? 'var(--vg-gold)' : 'rgba(242,238,230,0.6)', transition: 'color 0.2s' }}>
              <Heart size={15} style={{ fill: isFav ? 'var(--vg-gold)' : 'none', transition: 'fill 0.2s' }} />
            </button>
        </div>

        {/* Hotel info overlay */}
        <div style={{ position: hasPhotos ? 'absolute' : 'static', ...(hasPhotos ? { bottom: 0, left: 0, right: 0, zIndex: 2 } : {}), padding: `2rem ${VG.section.x}` }}>
          <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem' }}>
            <div>
              <div style={{ display: 'flex', gap: '2px', marginBottom: '0.5rem' }}>
                {Array.from({ length: hotel.starRating || 0 }).map((_, s: number) => (
                  <span key={s} style={{ color: onMediaGold, fontSize: '0.8rem' }}>★</span>
                ))}
              </div>
              <h1 style={{ fontFamily: 'var(--font-cormorant)', fontSize: 'clamp(1.8rem,4vw,3rem)', fontWeight: 300, color: onMedia, lineHeight: 1, marginBottom: '0.5rem' }}>
                {hotel.name}
              </h1>
              <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <MapPin size={13} color={onMediaMuted} />
                  <span style={{ fontFamily: 'var(--font-dm-sans)', fontSize: VG.font.small, color: onMediaMuted }}>
                    {hotel.cityRelation?.name || hotel.city}, {hotel.cityRelation?.country || hotel.country}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Star size={13} style={{ color: onMediaGold, fill: onMediaGold }} />
                  <span style={{ fontFamily: 'var(--font-space-mono)', fontSize: VG.font.small, color: onMediaGold }}>{hotel.rating?.toFixed(1)}</span>
                  <span dir="ltr" style={{ fontFamily: 'var(--font-dm-sans)', fontSize: VG.font.small, color: onMediaFaint, unicodeBidi: 'isolate' }}>({hotel.reviewCount} reviews)</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main content */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) 360px', gap: '2rem', padding: `2.5rem ${VG.section.x}`, maxWidth: '1400px', margin: '0 auto' }}
        className="hotel-detail-grid">
        <style>{'.hotel-mobile-cta{display:none}@media(max-width:900px){.hotel-thumbs{display:none!important}.hotel-detail-grid{grid-template-columns:1fr!important}.hotel-mobile-cta{display:flex}.hotel-detail-page{padding-bottom:calc(76px + var(--safe-b, 0px))}}'}</style>

        {/* Left */}
        <div>
          {/* Description */}
          <div style={{ background: 'var(--vg-bg-card)', border: '1px solid var(--vg-border)', padding: '2rem', marginBottom: '1px' }}>
            <div className="vg-overline" style={{ marginBottom: '1rem' }}>About This Hotel</div>
            <p style={{ fontFamily: 'var(--font-dm-sans)', fontSize: VG.font.body, color: 'var(--vg-text-2)', lineHeight: 1.85, margin: 0 }}>
              {hotel.description}
            </p>
          </div>

          {/* Amenities */}
          {hotel.amenities?.length > 0 && (
            <div style={{ background: 'var(--vg-bg-card)', border: '1px solid var(--vg-border)', borderTop: 'none', padding: '2rem', marginBottom: '1px' }}>
              <div className="vg-overline" style={{ marginBottom: '1.2rem' }}>Amenities</div>
              <AmenityGrid amenities={hotel.amenities} />
            </div>
          )}

          {/* Room types: keyboard-accessible radio group */}
          {(hotel.roomTypes?.length ?? 0) > 0 && (
            <div style={{ background: 'var(--vg-bg-card)', border: '1px solid var(--vg-border)', borderTop: 'none', padding: 'clamp(1rem,4vw,2rem)', marginBottom: '1px' }}>
              <div className="vg-overline" style={{ marginBottom: '1.2rem' }}>Select Room Type</div>
              <div role="radiogroup" aria-label="Room type" style={{ display: 'flex', flexDirection: 'column', gap: '1px', background: 'var(--vg-border)' }}>
                {hotel.roomTypes?.map((room: RoomType) => {
                  const active = selectedRoom?.type === room.type;
                  const details = [
                    room.beds ? `${room.beds} ${room.beds === 1 ? 'bed' : 'beds'}` : '',
                    room.size || '',
                    room.guests ? `up to ${room.guests} guests` : '',
                  ].filter(Boolean).join(' · ');
                  return (
                    <button key={room.type} type="button" role="radio" aria-checked={active} onClick={() => chooseRoom(room)}
                      style={{
                        width: '100%', font: 'inherit', textAlign: 'start', border: 'none',
                        background: active ? 'var(--vg-gold-dim)' : 'var(--vg-bg-card)',
                        borderInlineStart: `3px solid ${active ? 'var(--vg-gold)' : 'transparent'}`,
                        padding: '1.2rem 1.4rem', cursor: 'pointer', minHeight: '64px',
                        display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.6rem 1rem',
                        transition: VG.transition.normal,
                      }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontFamily: 'var(--font-cormorant)', fontSize: '1.15rem', fontWeight: 300, color: active ? 'var(--vg-gold)' : 'var(--vg-text)', marginBottom: '0.3rem' }}>{room.type}</div>
                        <div style={{ fontFamily: 'var(--font-dm-sans)', fontSize: VG.font.small, color: 'var(--vg-text-3)' }}><bdi dir="ltr" style={{ unicodeBidi: 'isolate' }}>{room.description || details}</bdi></div>
                      </div>
                      <div style={{ textAlign: 'end', flexShrink: 0 }}>
                        <div className="vg-stat-num" style={{ fontSize: '1.3rem' }}>{formatCurrency(room.price, hotel.currency)}</div>
                        <div style={{ ...monoLabel, color: 'var(--vg-text-3)' }}>PER NIGHT</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Reviews (loaded from /api/reviews: the hotel endpoint does not include them) */}
          <ReviewsSection
            itemId={hotel.id}
            itemType="hotel"
            label="Guest Reviews"
            emptyHint="Be the first to review this hotel."
            locale={locale}
            onWrite={() => setReviewOpen(true)}
            refreshKey={reviewsKey}
          />

          {/* Recently Viewed */}
          <div style={{ marginTop: '2.5rem' }}>
            <RecentlyViewed locale={locale} exclude={hotel.id} />
          </div>
        </div>

        {/* Sticky booking card */}
        <div>
          <div id="booking-card" style={{ background: 'var(--vg-bg-card)', border: '1px solid var(--vg-gold-border)', position: 'sticky', top: '80px', scrollMarginTop: '80px' }}>
            <div style={{ height: '2px', background: 'linear-gradient(to right, var(--vg-gold), var(--vg-gold-2))' }} />
            <div style={{ padding: '1.8rem' }}>
              <div className="vg-overline" style={{ marginBottom: '1.2rem' }}>Book Your Stay</div>

              <div style={{ marginBottom: '1.5rem', paddingBottom: '1.5rem', borderBottom: '1px solid var(--vg-border)' }}>
                <span className="vg-stat-num" style={{ fontSize: '2rem' }}>{formatCurrency(pricePerNight, hotel.currency)}</span>
                <span style={{ ...monoLabel, marginLeft: '0.5rem', color: 'var(--vg-text-3)' }}>/ NIGHT</span>
              </div>

              {/* Check-in */}
              <div style={{ marginBottom: '1rem' }}>
                <label style={{ ...monoLabel, display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.5rem' }}>
                  <Calendar size={14} aria-hidden /> Check-in
                </label>
                <input type="date" lang={locale} min={today} value={bookingData.checkIn}
                  onChange={e => setCheckIn(e.target.value)}
                  style={inputBase}
                  onFocus={e => Object.assign(e.target.style, inputFocus)}
                  onBlur={e => Object.assign(e.target.style, inputBlur)} />
              </div>

              {/* Check-out */}
              <div style={{ marginBottom: '1rem' }}>
                <label style={{ ...monoLabel, display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.5rem' }}>
                  <Calendar size={14} aria-hidden /> Check-out
                </label>
                <input type="date" lang={locale} min={bookingData.checkIn ? addDays(bookingData.checkIn, 1) : addDays(today, 1)} value={bookingData.checkOut}
                  onChange={e => setBookingData(b => ({ ...b, checkOut: e.target.value }))}
                  style={inputBase}
                  onFocus={e => Object.assign(e.target.style, inputFocus)}
                  onBlur={e => Object.assign(e.target.style, inputBlur)} />
              </div>

              {/* Guests + Rooms (steppers, capacity-aware) */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '0.75rem', marginBottom: '0.6rem' }}>
                <Stepper label="Guests" icon={<Users size={14} aria-hidden />} value={bookingData.guests}
                  min={1} max={maxGuests} onChange={setGuests} />
                <Stepper label="Rooms" icon={<BedDouble size={14} aria-hidden />} value={bookingData.rooms}
                  min={minRooms} max={MAX_ROOMS} onChange={setRooms} />
              </div>
              <div style={{ fontFamily: 'var(--font-dm-sans)', fontSize: VG.font.small, color: 'var(--vg-text-3)', marginBottom: '1.5rem', lineHeight: 1.5 }}>
                {selectedRoom?.type ? `${selectedRoom.type}: ` : ''}up to {capacity} {capacity === 1 ? 'guest' : 'guests'} per room.
              </div>

              {/* Stay summary */}
              {nights > 0 && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem', fontFamily: 'var(--font-dm-sans)', fontSize: VG.font.small, color: 'var(--vg-text-2)' }}>
                  <CalendarDays size={14} color="var(--vg-gold)" aria-hidden style={{ flexShrink: 0 }} />
                  <span>{formatStay(bookingData.checkIn, bookingData.checkOut, locale)} · {nights} {nights === 1 ? 'night' : 'nights'}</span>
                </div>
              )}

              {/* Price breakdown. Every number below is the server's: quote.total
                  is the exact amount /api/bookings stores and the Pi payment charges. */}
              {nights > 0 && quote && (
                <div style={{ background: 'var(--vg-bg-surface)', padding: '1rem', marginBottom: '1.2rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                    <span style={{ fontFamily: 'var(--font-dm-sans)', fontSize: VG.font.small, color: 'var(--vg-text-3)' }}>
                      {formatCurrency(quote.nightlyPrice, hotel.currency)} × {quote.nights} {quote.nights === 1 ? 'night' : 'nights'} × {quote.rooms} {quote.rooms === 1 ? 'room' : 'rooms'}
                    </span>
                    <span data-testid="booking-subtotal" style={{ fontFamily: 'var(--font-dm-sans)', fontSize: VG.font.small, color: 'var(--vg-text-2)' }}>{formatPiExact(piSubtotal)}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                    <span style={{ fontFamily: 'var(--font-dm-sans)', fontSize: VG.font.small, color: 'var(--vg-text-3)' }}>Service fee (10%)</span>
                    <span data-testid="booking-fee" style={{ fontFamily: 'var(--font-dm-sans)', fontSize: VG.font.small, color: 'var(--vg-text-2)' }}>{formatPiExact(piFee)}</span>
                  </div>
                  <div style={{ height: '1px', background: 'var(--vg-border)', margin: '0.5rem 0' }} />
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '0.5rem' }}>
                    <span style={{ ...monoLabel }}>FINAL TOTAL</span>
                    <span className="vg-stat-num" data-testid="booking-total" style={{ fontSize: '1.1rem' }}>{formatPiExact(piTotal)}</span>
                  </div>
                  <p data-testid="booking-total-note" style={{ fontFamily: 'var(--font-dm-sans)', fontSize: VG.font.small, color: 'var(--vg-text-3)', lineHeight: 1.5, margin: '0.5rem 0 0' }}>
                    {locale === 'ar'
                      ? 'المبلغ النهائي — هذا بالضبط ما تدفعه. لا تُضاف أي رسوم عند الدفع.'
                      : 'Final amount — this is exactly what you pay. Nothing is added at checkout.'}
                  </p>
                </div>
              )}

              {nights > 0 && !quote && (
                <p style={{ fontFamily: 'var(--font-dm-sans)', fontSize: VG.font.small, color: 'var(--vg-text-3)', lineHeight: 1.5, marginBottom: '1.2rem' }}>
                  {locale === 'ar'
                    ? 'لا يمكن تسعير هذه الغرفة الآن — اختر نوع غرفة آخر.'
                    : 'This room cannot be priced right now — please choose another room type.'}
                </p>
              )}

              <button onClick={handleBooking} className="vg-btn-primary" style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.6rem', padding: '1.1rem', fontSize: VG.font.button, letterSpacing: VG.tracking.normal }}>
                <CalendarCheck size={16} aria-hidden />
                {quote ? `Book Now · ${formatPiExact(piTotal)}` : 'Book Now'}
              </button>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginTop: '0.9rem', fontFamily: 'var(--font-dm-sans)', fontSize: VG.font.small, color: 'var(--vg-text-3)', lineHeight: 1.5 }}>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem' }}>
                  <Lock size={14} aria-hidden style={{ flexShrink: 0, marginTop: '0.15rem' }} />
                  <span>Pay securely with Pi. The exact π amount is shown before you confirm.</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem' }}>
                  <ShieldCheck size={14} aria-hidden style={{ flexShrink: 0, marginTop: '0.15rem' }} />
                  <span>{locale === 'ar' ? 'الإلغاء والاسترداد بالطلب — كل طلب يُراجع على حدة' : 'Cancellation and refunds are by request — each request is reviewed individually'}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile: the booking card is the LAST block on small screens, so keep a
          sticky call-to-action above the bottom nav until the card is in view. */}
      {!bookingCardVisible && (
        <div className="hotel-mobile-cta" style={{ position: 'fixed', insetInline: 0, bottom: 'calc(var(--bnavH, 70px) + var(--safe-b, 0px))', zIndex: 150, alignItems: 'center', justifyContent: 'space-between', gap: '1rem', padding: '0.75rem 1rem', background: 'var(--vg-bg-card)', borderTop: '1px solid var(--vg-gold-border)' }}>
          <div>
            <div style={{ ...monoLabel, marginBottom: '0.15rem' }}>{quote ? `${quote.nights} ${quote.nights === 1 ? 'night' : 'nights'}` : 'From'}</div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.35rem' }}>
              <span className="vg-stat-num" style={{ fontSize: '1.3rem' }}>{quote ? formatPiExact(piTotal) : formatCurrency(pricePerNight, hotel.currency)}</span>
              {!quote && <span style={{ ...monoLabel, color: 'var(--vg-text-3)' }}>/ NIGHT</span>}
            </div>
          </div>
          <button onClick={quote ? handleBooking : scrollToBooking} className="vg-btn-primary" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.85rem 1.4rem', whiteSpace: 'nowrap' }}>
            <CalendarCheck size={16} aria-hidden />
            {quote ? 'Book Now' : 'Select Dates'}
          </button>
        </div>
      )}
    </div>
  );
}
