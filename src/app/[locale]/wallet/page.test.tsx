// @vitest-environment jsdom
//
// /wallet was hardcoded English with toLocaleDateString('en-US'), so an
// Arabic visitor got English labels and "Mar 4, 2026". The copy now comes from
// translations.ts and the dates and amounts from Intl with the page's locale.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mount, type Mounted } from '../../../../tests/render';

const mocks = vi.hoisted(() => ({ usePi: vi.fn(), params: { locale: 'en' } }));

vi.mock('next/navigation', () => ({ useParams: () => mocks.params }));
vi.mock('@/components/providers/pi-provider', () => ({ usePi: mocks.usePi }));

import WalletPage from './page';

let page: Mounted | null = null;

const piState = (over: Record<string, unknown> = {}) => ({
  isAvailable: true,
  isAuthenticated: true,
  user: { username: 'pioneer' },
  authenticate: vi.fn(),
  paymentHistory: [],
  activePayment: null,
  ...over,
});

beforeEach(() => {
  mocks.params.locale = 'en';
  mocks.usePi.mockReturnValue(piState());
});

afterEach(() => {
  page?.unmount();
  page = null;
  vi.clearAllMocks();
});

describe('wallet', () => {
  it('explains that Pi Browser is required, in the visitor\'s language', async () => {
    mocks.usePi.mockReturnValue(piState({ isAvailable: false }));

    page = await mount(<WalletPage />);

    expect(page.text()).toContain('Pi Browser Required');
    expect(page.text()).not.toContain('Payment History');
  });

  it('asks for the Pi wallet when the visitor is not signed in with Pi', async () => {
    mocks.usePi.mockReturnValue(piState({ isAuthenticated: false }));

    page = await mount(<WalletPage />);

    expect(page.text()).toContain('Connect Pi Wallet');
    expect(page.text()).toContain('Sign in with Pi to see your payment history.');
  });

  it('says so when there is no payment history yet', async () => {
    page = await mount(<WalletPage />);

    expect(page.text()).toContain('No Transactions');
    expect(page.text()).toContain('Payment History');
  });

  it('renders history with locale dates, locale numbers and translated statuses', async () => {
    mocks.params.locale = 'ar';
    mocks.usePi.mockReturnValue(piState({
      paymentHistory: [{
        identifier: 'pi_1',
        amount: 3.5,
        memo: 'حجز فندق',
        status: 'completed',
        createdAt: new Date('2026-03-04T12:00:00.000Z'),
      }],
    }));

    page = await mount(<WalletPage />, () => document.body.textContent!.includes('حجز فندق'));

    const text = page.text();
    expect(text).toContain('سجل المدفوعات');
    expect(text).toContain('مكتمل');
    expect(text).toContain(new Intl.NumberFormat('ar').format(3.5));

    const arabicDate = new Intl.DateTimeFormat('ar', { year: 'numeric', month: 'short', day: 'numeric' })
      .format(new Date('2026-03-04T12:00:00.000Z'));
    expect(text).toContain(arabicDate);
    expect(text).not.toContain('Mar 4, 2026');
    expect(text).not.toContain('No Transactions');
  });
});
