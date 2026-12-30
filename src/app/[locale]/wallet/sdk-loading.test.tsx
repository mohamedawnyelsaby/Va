// @vitest-environment jsdom
//
// FE-16: the wallet said "Pi Browser required" while the SDK was still loading.
//
// `isAvailable` is false for two different reasons - the SDK has not answered
// yet, and the SDK answered "not in Pi Browser" - and the page treated them the
// same, so a person already in Pi Browser was told to open Pi Browser.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { mount, type Mounted } from '../../../../tests/render';

const m = vi.hoisted(() => ({ status: 'initializing' }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useParams: () => ({ locale: 'en' }),
}));
vi.mock('@/components/providers/pi-provider', () => ({
  usePi: () => ({
    sdkStatus: m.status,
    isAvailable: m.status === 'available',
    isAuthenticated: false,
    user: null,
    authenticate: vi.fn(),
    paymentHistory: [],
    activePayment: null,
  }),
}));

import WalletPage from './page';
import { translations } from '@/lib/i18n/translations';

let mounted: Mounted | null = null;

afterEach(() => {
  mounted?.unmount();
  mounted = null;
});

describe('the wallet while the SDK loads', () => {
  it('says it is connecting, not that Pi is missing', async () => {
    m.status = 'initializing';
    mounted = await mount(<WalletPage />);

    const text = mounted.container.textContent ?? '';
    expect(text).toContain(translations.en.pages.wallet.connecting);
    expect(text).not.toContain(translations.en.pages.wallet.noBrowser);
  });

  it('still says Pi Browser is required once the SDK has answered unavailable', async () => {
    m.status = 'unavailable';
    mounted = await mount(<WalletPage />);

    const text = mounted.container.textContent ?? '';
    expect(text).toContain(translations.en.pages.wallet.noBrowser);
    expect(text).not.toContain(translations.en.pages.wallet.connecting);
  });
});
