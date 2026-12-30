// @vitest-environment jsdom
//
// FE-17: the payment screen showed a developer diagnostic and an unformatted
// amount.
//
// `SDK: {sdkStatus} · Pi: ✓` sat under the pay button, and the charge rendered as
// the raw float - a server charge of 1382.3040000000001 showed every digit of its
// floating-point tail on the button a person was about to approve.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { mount, type Mounted } from '../../../tests/render';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useParams: () => ({ locale: 'en' }),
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

let mounted: Mounted | null = null;

afterEach(() => {
  mounted?.unmount();
  mounted = null;
});

describe('the payment screen', () => {
  it('shows the charge exactly and no diagnostic', async () => {
    mounted = await mount(
      <PaymentFlow
        locale="en"
        booking={{
          id: 'b1',
          amount: 1382.3040000000001,
          currency: 'USD',
          totalPrice: 1382.3,
          hotelName: 'A Hotel',
          roomType: 'Standard',
          checkIn: '2026-05-01',
          checkOut: '2026-05-03',
          nights: 2,
        } as never}
      />
    );

    const text = mounted.container.textContent ?? '';
    expect(text).toContain('1,382.30');
    expect(text).not.toContain('0000000001');
    expect(text).not.toMatch(/SDK:/);
  });
});
