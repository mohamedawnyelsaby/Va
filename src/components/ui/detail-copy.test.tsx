// @vitest-environment node
//
// Rows 3, 4 and 9 of the Phase 1 review: the reviews list and the review modal
// used to render hardcoded English, and the star ratings were bare glyphs with
// no accessible name.
//
// The first check is the one that keeps this from coming back: every string in
// the Arabic copy must differ from its English twin. A key someone adds later
// and forgets to translate fails here instead of shipping an English word into
// an Arabic page.
import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ReviewsView, type ReviewItem } from '@/components/ui/ReviewsSection';
import { ReviewModal } from '@/components/ui/ReviewModal';
import { t } from '@/lib/i18n/translations';

vi.mock('@/components/ui/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));

const noop = vi.fn();

const review = (over: Partial<ReviewItem> = {}): ReviewItem => ({
  id: 'r1',
  rating: 4,
  title: 'Lovely stay',
  comment: 'Clean rooms and a great breakfast.',
  verified: true,
  createdAt: '2026-09-15T10:00:00.000Z',
  user: { name: 'Mona' },
  ...over,
});

describe('the Arabic copy is actually Arabic', () => {
  // The only values that are legitimately identical in both languages: a
  // placeholder-only template with no words in it.
  const ALLOWED_SAME = new Set(['valueLabelTemplate']);

  const blocks = ['hotelDetail', 'paymentFlow', 'reviews', 'reviewModal'] as const;

  it.each(blocks)('%s: no key is left in English', (block) => {
    const en = t('en')[block] as unknown as Record<string, unknown>;
    const ar = t('ar')[block] as unknown as Record<string, unknown>;
    const same: string[] = [];
    for (const [key, value] of Object.entries(en)) {
      if (typeof value !== 'string' || ALLOWED_SAME.has(key)) {continue;}
      if (ar[key] === value) {same.push(`${key}: ${value}`);}
    }
    expect(same, `${block} keys still in English`).toEqual([]);
  });

  it.each(blocks)('%s: both languages define the same keys', (block) => {
    const en = Object.keys(t('en')[block]).sort();
    const ar = Object.keys(t('ar')[block]).sort();
    expect(ar).toEqual(en);
  });
});

describe('row 4: the review modal speaks the page language', () => {
  const props = { isOpen: true, onClose: noop, itemId: 'h1', itemName: 'Nile Grand', itemType: 'hotel' as const };

  it('renders English in English and Arabic in Arabic', () => {
    const en = renderToStaticMarkup(<ReviewModal {...props} locale="en" />);
    expect(en).toContain('Write a Review');
    expect(en).toContain('Submit Review');
    expect(en).toContain('Title (optional)');
    expect(en).not.toContain('اكتب تقييمك');

    const ar = renderToStaticMarkup(<ReviewModal {...props} locale="ar" />);
    expect(ar).toContain('اكتب تقييمك');
    expect(ar).toContain('إرسال التقييم');
    expect(ar).toContain('العنوان (اختياري)');
    expect(ar).not.toContain('Write a Review');
    expect(ar).not.toContain('Submit Review');
  });

  it('names every star, in both languages (row 9)', () => {
    const en = renderToStaticMarkup(<ReviewModal {...props} locale="en" />);
    for (const n of [1, 2, 3, 4, 5]) {
      expect(en).toContain(`aria-label="${n} out of 5 stars"`);
    }
    const ar = renderToStaticMarkup(<ReviewModal {...props} locale="ar" />);
    for (const n of [1, 2, 3, 4, 5]) {
      expect(ar).toContain(`aria-label="${n} من 5 نجوم"`);
    }
    // The glyph itself must not be part of the name.
    expect(en).toContain('<span aria-hidden="true">★</span>');
  });

  it('names the close button instead of leaving it an unlabelled icon', () => {
    expect(renderToStaticMarkup(<ReviewModal {...props} locale="en" />)).toContain('aria-label="Close"');
    expect(renderToStaticMarkup(<ReviewModal {...props} locale="ar" />)).toContain('aria-label="إغلاق"');
  });
});

describe('row 3: the reviews list speaks the page language', () => {
  const base = { label: 'Guest Reviews', total: 0, emptyHint: 'Be the first to review this hotel.', onWrite: noop, onRetry: noop };

  it('renders the empty state in Arabic', () => {
    const ar = renderToStaticMarkup(
      <ReviewsView {...base} label="تقييمات الضيوف" emptyHint="كن أول من يقيّم هذا الفندق." state="ready" reviews={[]} locale="ar" />
    );
    expect(ar).toContain('لا توجد تقييمات بعد');
    expect(ar).toContain('اكتب تقييماً');
    expect(ar).not.toContain('No reviews yet');
    expect(ar).not.toContain('Write Review');
  });

  it('renders the loading and error states in Arabic', () => {
    const loading = renderToStaticMarkup(<ReviewsView {...base} state="loading" reviews={[]} locale="ar" />);
    expect(loading).toContain('جارٍ تحميل التقييمات…');
    const error = renderToStaticMarkup(<ReviewsView {...base} state="error" reviews={[]} locale="ar" />);
    expect(error).toContain('تعذّر تحميل التقييمات.');
    expect(error).toContain('إعادة المحاولة');
  });

  it('translates the reviewer fallback and the verified mark', () => {
    const ar = renderToStaticMarkup(
      <ReviewsView {...base} label="تقييمات الضيوف" emptyHint="كن أول من يقيّم هذا الفندق." state="ready" reviews={[review({ user: { name: null } })]} locale="ar" />
    );
    expect(ar).toContain('زائر');
    expect(ar).toContain('موثّق');
    expect(ar).not.toContain('Guest');
  });

  it('exposes the rating as a named image, not a bare span (row 9)', () => {
    const en = renderToStaticMarkup(<ReviewsView {...base} state="ready" reviews={[review({ rating: 4 })]} locale="en" />);
    expect(en).toContain('role="img"');
    expect(en).toContain('aria-label="4 out of 5"');
    const ar = renderToStaticMarkup(<ReviewsView {...base} state="ready" reviews={[review({ rating: 4 })]} locale="ar" />);
    expect(ar).toContain('aria-label="4 من 5"');
  });
});
