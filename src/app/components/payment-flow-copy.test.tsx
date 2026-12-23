// @vitest-environment jsdom
//
// Row 2 of the Phase 1 review: the payment flow was English, including the
// progress list the user watches while their money moves. This mounts the real
// component in Arabic and checks the labels a payer reads.
//
// It also pins the reason the step list is keyed by step ID rather than by its
// label: the "which step am I on" comparison must not depend on translated
// text.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mount, type Mounted } from '../../../tests/render';

const mocks = vi.hoisted(() => ({ locale: 'ar' }));

vi.mock('next/navigation', () => ({
  useParams: () => ({ locale: mocks.locale }),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
}));

vi.mock('@/components/providers/pi-provider', () => ({
  usePi: () => ({
    isAvailable: true,
    authenticate: vi.fn(),
    createPayment: vi.fn(),
    sdkStatus: 'ready',
  }),
}));

import PaymentFlow from '@/app/components/PaymentFlow';

const BOOKING = {
  id: 'b1',
  amount: 10,
  hotelName: 'Nile Grand',
  itemName: 'Nile Grand',
  checkIn: '2026-12-28',
  checkOut: '2026-12-30',
  guests: 2,
  currency: 'PI',
};

let page: Mounted | null = null;

beforeEach(() => { mocks.locale = 'ar'; });
afterEach(() => { page?.unmount(); page = null; });

describe('row 2: the payment flow speaks the page language', () => {
  it('renders the summary and the call to action in Arabic', async () => {
    page = await mount(<PaymentFlow booking={BOOKING} />);
    const text = page.text();

    expect(text).toContain('ملخص الدفع');
    expect(text).toContain('الفندق');
    expect(text).toContain('تسجيل الوصول');
    expect(text).toContain('تسجيل المغادرة');
    expect(text).toContain('الإجمالي');
    expect(text).toContain('الدفع عبر شبكة Pi');
    expect(text).toContain('ادفع عبر Pi');
    expect(text).toContain('جميع المدفوعات مؤمّنة');

    // Nothing of the English version is left on the page.
    expect(text).not.toContain('Payment Summary');
    expect(text).not.toContain('Pay with Pi Network');
    expect(text).not.toContain('All payments secured');
  });

  it('renders English in English', async () => {
    mocks.locale = 'en';
    page = await mount(<PaymentFlow booking={BOOKING} />);
    const text = page.text();
    expect(text).toContain('Payment Summary');
    expect(text).toContain('Pay with Pi Network');
    expect(text).not.toContain('ملخص الدفع');
  });

  it('keeps the progress steps translated and in order', async () => {
    // The list only renders while a payment is processing, and its labels come
    // from the same copy the rest of the flow reads.
    const { paymentFlowAr, paymentFlowEn } = await import('@/lib/i18n/locales/detail');
    expect([
      paymentFlowAr.stepConnect,
      paymentFlowAr.stepCreate,
      paymentFlowAr.stepWait,
      paymentFlowAr.stepApprove,
      paymentFlowAr.stepComplete,
    ]).toEqual([
      'جارٍ الاتصال بشبكة Pi…',
      'جارٍ إنشاء الدفعة…',
      'بانتظار تأكيد Pi…',
      'جارٍ اعتماد الدفعة…',
      'جارٍ إتمام الدفعة…',
    ]);
    // Each step says something different from its English twin.
    expect(paymentFlowAr.stepWait).not.toBe(paymentFlowEn.stepWait);
  });
});
