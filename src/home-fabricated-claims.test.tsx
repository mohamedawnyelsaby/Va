// src/home-fabricated-claims.test.tsx
//
// The homepage shipped two claims the app cannot back, both visible to a
// visitor:
//
//   * a "carbon footprint" card whose flight distance came from a hash of the
//     two city names, so the kilometres, the CO2 figure and the offset price
//     it showed were all invented;
//   * a footer line promising Pi rewards, while CASHBACK_RATE is 0 in
//     src/lib/pricing.ts — nothing is ever paid out.
//
// Both are gone. The "Exclusive AI Features" section went the same way later:
// its three cards each promised a tool (mood concierge, visa checker, AI
// translation) and every one of them answered with a refusal, because the only
// AI route plans trips. A card that cannot do what it says is the same defect
// as an invented figure.
//
// These tests render the real home page and the real footer in the two
// languages the audience lands in and fail if any of it comes back. They are
// render tests on purpose: the promise was in the pixels, not in a constant, so
// a passing build said nothing about it.
// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Suspense } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { AnchorHTMLAttributes, ReactNode } from 'react';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  useParams: () => ({ locale: 'en' }),
  usePathname: () => '/',
}));

vi.mock('next/link', () => ({
  __esModule: true,
  default: ({ href, children, ...rest }: { href: string; children?: ReactNode } & AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={href} {...rest}>{children}</a>
  ),
}));

vi.mock('next/image', () => ({
  __esModule: true,
  // eslint-disable-next-line @next/next/no-img-element -- a test stub, not app markup
  default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}));

import HomePage from '@/app/[locale]/page';
import { Footer } from '@/components/layout/footer';
import { translations, type Locale } from '@/lib/i18n/translations';
import { mount, type Mounted } from '../tests/render';

/** What the carbon calculator said, in English and in Arabic. */
const CARBON_EN = [/carbon/i, /CO2/i, /CO₂/i, /kilometre|kilometer|\bkm\b/i, /\boffset\b/i, /\btrees?\b/i];
const CARBON_AR = [/كربون/, /CO2/i, /CO₂/i, /تعويض/, /شجر/];

/** The rewards promise, in English and in Arabic. */
const REWARDS_EN = [/reward/i, /cashback/i, /\bearn/i, /\bpoints?\b/i];
const REWARDS_AR = [/مكافآ/, /مكافا/, /اكسب/, /كاش باك/];

const rendered: Mounted[] = [];

beforeEach(() => {
  // The page fetches /api/cities and /api/hotels on mount; empty results are
  // enough — the claims under test do not depend on them.
  vi.stubGlobal('fetch', vi.fn(async () => ({
    ok: true,
    json: async () => ({ cities: [], hotels: [], pagination: { total: 0 } }),
  })));
});

afterEach(() => {
  while (rendered.length > 0) {rendered.pop()?.unmount();}
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

/** Mount the real home page for a locale and wait until its sections are on screen. */
async function renderHome(locale: string, readyText: string): Promise<string> {
  const page = await mount(
    <Suspense fallback={<div>loading</div>}>
      <HomePage params={Promise.resolve({ locale })} />
    </Suspense>,
    () => (document.body.textContent ?? '').includes(readyText),
  );
  rendered.push(page);
  return page.text();
}

describe('the home page shows no invented carbon figure', () => {
  it('renders the home page in English without a calculator or an AI card that refuses', async () => {
    // Waiting for this line also proves the empty destinations grid explains itself.
    const text = await renderHome('en', 'Destinations open with the catalogue');

    expect(text).toContain('Destinations open with the catalogue: hotel listings and bookings are not open yet.');

    // The three "Exclusive AI Features" cards each promised a tool and then
    // answered with a refusal (the endpoint only plans trips), so the whole
    // section is gone - the calculator with it.
    expect(text).not.toContain('Exclusive AI Features');
    expect(text).not.toContain('Emotional AI Concierge');
    expect(text).not.toContain('Smart Visa Checker');
    expect(text).not.toContain('AI Translation');
    expect(text).not.toContain('AI Budget Planner');

    for (const pattern of CARBON_EN) {
      expect(text, `homepage still shows ${pattern}`).not.toMatch(pattern);
    }
  });

  it('renders the home page in Arabic without a calculator or an AI card that refuses', async () => {
    const text = await renderHome('ar', 'تُفتح الوجهات مع القوائم');

    expect(text).toContain('تُفتح الوجهات مع القوائم: قوائم الفنادق والحجوزات غير متاحة حالياً.');

    expect(text).not.toContain('مميزات الذكاء الاصطناعي الحصرية');
    expect(text).not.toContain('مستشار المزاج بالذكاء الاصطناعي');
    expect(text).not.toContain('فاحص التأشيرة الذكي');
    expect(text).not.toContain('ترجمة بالذكاء الاصطناعي');
    expect(text).not.toContain('مخطط الميزانية الذكي');

    for (const pattern of CARBON_AR) {
      expect(text, `homepage still shows ${pattern}`).not.toMatch(pattern);
    }
  });
});

describe('the footer promises no rewards the app cannot pay', () => {
  it('English footer carries no rewards or cashback promise', () => {
    const html = renderToStaticMarkup(<Footer locale="en" />);

    expect(html).toContain('Va Travel');
    for (const pattern of REWARDS_EN) {
      expect(html, `footer still promises ${pattern}`).not.toMatch(pattern);
    }
  });

  it('Arabic footer carries no rewards or cashback promise', () => {
    const html = renderToStaticMarkup(<Footer locale="ar" isRTL />);

    for (const pattern of REWARDS_AR) {
      expect(html, `footer still promises ${pattern}`).not.toMatch(pattern);
    }
  });
});

// Every promise string this commit removed from the locale files,
// verbatim and in every language. The regexes above only work in the two
// languages the audience reads; a translation is not something a pattern can
// recognise, so the other six are covered by matching the exact strings that
// were taken out.
const REMOVED_PROMISES: string[] = [
  'سافر واكسب',
  'استمتع برحلتك واكسب مكافآت Pi مقابل كل حجز وتقييم.',
  'اكسب مكافآت Pi',
  'احصل على Pi مقابل كل حجز وتقييم وإحالة على المنصة.',
  'سافر، اكسب المكافآت، واترك تقييمات موثقة.',
  'منصة سفر عالمية مدعومة بالذكاء الاصطناعي مبنية على شبكة Pi. احجز واستكشف واكسب مكافآت Pi.',
  'احصل على مكافآت Pi حصرية وأخبار الوجهات.',
  'اربط محفظة Pi للاطلاع على رصيدك وكسب مكافآت على كل حجز.',
  'Reisen & Verdienen',
  'Genießen Sie Ihre Reise und verdienen Sie Pi-Prämien für jede Buchung.',
  'Pi-Prämien Verdienen',
  'Erhalten Sie Pi für jede Buchung, Bewertung und Empfehlung.',
  'Reisen, Prämien verdienen und verifizierte Bewertungen hinterlassen.',
  'KI-gestützte globale Reiseplattform auf Pi Network. Buchen, entdecken und verdienen.',
  'Erhalten Sie exklusive Pi-Prämien und Reiseziel-News.',
  'Verbinden Sie Ihr Pi-Wallet, um Ihr Guthaben zu sehen und Prämien zu verdienen.',
  'Travel & Earn',
  'Enjoy your trip and earn Pi rewards for every booking and review.',
  'Earn Pi Rewards',
  'Receive Pi for every booking, review, and referral you make on the platform.',
  'Travel, earn rewards, and leave verified reviews.',
  'AI-powered global travel platform built on the Pi Network. Book, explore, and earn Pi rewards.',
  'Get exclusive Pi rewards and destination news.',
  'Viajar y Ganar',
  'Disfruta tu viaje y gana recompensas Pi por cada reserva y reseña.',
  'Gana Recompensas Pi',
  'Recibe Pi por cada reserva, reseña y referido en la plataforma.',
  'Viaja, gana recompensas y deja reseñas verificadas.',
  'Plataforma de viajes global con IA construida sobre Pi Network. Reserva, explora y gana.',
  'Obtén recompensas Pi exclusivas y noticias de destinos.',
  'Conecta tu billetera Pi para ver tu saldo y ganar recompensas.',
  'Voyager & Gagner',
  'Profitez de votre voyage et gagnez des récompenses Pi.',
  'Gagnez des Récompenses Pi',
  'Recevez des Pi pour chaque réservation, avis et parrainage.',
  'Voyagez, gagnez des récompenses, et laissez des avis vérifiés.',
  'Plateforme de voyage mondiale propulsée par l\'IA sur Pi Network. Réservez, explorez et gagnez.',
  'Obtenez des récompenses Pi exclusives et des actualités de destinations.',
  'Connectez votre portefeuille Pi pour voir votre solde et gagner des récompenses.',
  '旅行して稼ぐ',
  '旅行を楽しみ、予約やレビューでPiリワードを獲得。',
  'Piリワードを獲得',
  'プラットフォームでの予約、レビュー、紹介ごとにPiを獲得。',
  '旅行し、リワードを獲得し、認証済みレビューを残す。',
  'Pi Networkに構築されたAI搭載グローバル旅行プラットフォーム。予約、探索、Piリワード獲得。',
  '限定Piリワードと目的地ニュースを取得。',
  'Pi Walletを接続して残高を確認し、予約ごとにキャッシュバックを獲得。',
  'Путешествуйте и зарабатывайте',
  'Наслаждайтесь поездкой и зарабатывайте Pi за каждое бронирование и отзыв.',
  'Зарабатывайте Pi',
  'Получайте Pi за каждое бронирование, отзыв и реферала.',
  'Путешествуйте, зарабатывайте награды и оставляйте проверенные отзывы.',
  'Получайте эксклюзивные Pi-награды и новости о направлениях.',
  'Подключите кошелёк Pi для просмотра баланса и получения кэшбэка.',
  '旅行并赚取',
  '享受旅程，为每次预订和评价赚取Pi奖励。',
  '赚取Pi奖励',
  '每次预订、评价和推荐都能获得Pi。',
  '旅行、赚取奖励、留下认证评价。',
  '基于Pi Network的AI驱动全球旅行平台。预订、探索并赚取Pi奖励。',
  '获取专属Pi奖励和目的地新闻。',
  '连接Pi钱包以查看余额并在每次预订中赚取返现。',
];

const LOCALES: Locale[] = ['en', 'ar', 'fr', 'es', 'de', 'zh', 'ja', 'ru'];

describe('no locale object still carries an AI card that refuses', () => {
  it('drops the card copy and its section heading from all eight locales', () => {
    for (const locale of LOCALES) {
      // The section is gone, so every one of its strings goes with it.
      expect(translations[locale], `${locale} still carries aiCards`).not.toHaveProperty('aiCards');
      expect(translations[locale].home, `${locale} still carries home.aiFeatures`).not.toHaveProperty('aiFeatures');
    }
  });
});

describe('no locale object still carries a promise this commit removed', () => {
  it('drops every removed string from all eight locales, not just the two that render', () => {
    for (const locale of LOCALES) {
      // The whole locale object, serialised: a promise cannot hide in a nested key.
      const blob = JSON.stringify(translations[locale]);
      for (const removed of REMOVED_PROMISES) {
        expect(blob, `${locale} still carries ${JSON.stringify(removed)}`).not.toContain(removed);
      }
    }
  });
});
