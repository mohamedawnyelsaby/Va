// @vitest-environment jsdom
//
// FE-4: the checkout component is hardcoded English.
//
// This row is the proof, not a change: at 71d80af every string in PaymentFlow
// comes from t(locale).paymentFlow, and both languages carry all of the keys.
// The test exists so an English literal cannot creep back onto an Arabic page.
// A literal that reads like a sentence is also invisible to the grep in the row
// (it can be a fragment), which is why the render is the check that matters.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { mount, type Mounted } from '../../../tests/render';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useParams: () => ({ locale: 'ar' }),
}));
vi.mock('@/components/providers/pi-provider', () => ({
  usePi: () => ({
    isAvailable: true,
    sdkStatus: 'available',
    isAuthenticated: true,
    user: { uid: 'u1', username: 'pioneer' },
    createPayment: vi.fn(),
  }),
}));

import PaymentFlow from './PaymentFlow';
import { paymentFlowEn } from '@/lib/i18n/locales/detail';

let mounted: Mounted | null = null;

afterEach(() => {
  mounted?.unmount();
  mounted = null;
});

describe('the Arabic checkout', () => {
  it('renders no English sentence on the Arabic checkout', async () => {
    mounted = await mount(
      <PaymentFlow
        booking={{
          id: 'b1',
          amount: 1382.3040000000001,
          currency: 'USD',
          totalPrice: 1382.3,
          // Arabic data, so a match can only come from the copy.
          hotelName: 'فندق النيل',
          roomType: 'غرفة مزدوجة',
          checkIn: '2026-05-01',
          checkOut: '2026-05-03',
          nights: 2,
        } as never}
      />
    );

    const text = mounted.container.textContent ?? '';
    expect(text.length).toBeGreaterThan(0);

    const copy = paymentFlowEn as unknown as Record<string, string>;
    const leaked = Object.entries(copy)
      .filter(([, value]) => typeof value === 'string' && value.length > 3 && !value.includes('{'))
      .filter(([, value]) => text.includes(value))
      .map(([key, value]) => `${key}: ${value}`);

    expect(leaked, `English copy on the Arabic page: ${leaked.join(' | ')}`).toEqual([]);
  });
});
