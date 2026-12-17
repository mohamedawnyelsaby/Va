// @vitest-environment jsdom
//
// Defect: the sign-in button was disabled only while a login was in flight, so
// a tap in the first seconds after the page opened (SDK script still loading on
// a slow connection) toasted "Pi Browser Required / Please open this app in Pi
// Browser" to a user who was already inside Pi Browser. The toast may only
// appear once the provider says the SDK is genuinely unavailable.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mount, type Mounted } from '../../../../../tests/render';

const mocks = vi.hoisted(() => ({
  usePi: vi.fn(),
  toast: vi.fn(),
  params: { locale: 'en' },
}));

vi.mock('next/navigation', () => ({ useParams: () => mocks.params }));
vi.mock('next-auth/react', () => ({ signIn: vi.fn() }));
vi.mock('@/components/providers/pi-provider', () => ({ usePi: mocks.usePi }));
vi.mock('@/components/ui/use-toast', () => ({ useToast: () => ({ toast: mocks.toast }) }));

import SignInPage from './page';

let page: Mounted | null = null;

const piState = (over: Record<string, unknown> = {}) => ({
  sdkStatus: 'available',
  isAvailable: true,
  authenticate: vi.fn(),
  ...over,
});

function signInButton(): HTMLButtonElement | null {
  return page?.container.querySelector('button') ?? null;
}

beforeEach(() => {
  mocks.usePi.mockReturnValue(piState());
});

afterEach(() => {
  page?.unmount();
  page = null;
  vi.clearAllMocks();
});

describe('sign-in while the Pi SDK is still loading', () => {
  it('waits instead of claiming the user is outside Pi Browser', async () => {
    mocks.usePi.mockReturnValue(piState({ sdkStatus: 'initializing', isAvailable: false }));

    page = await mount(<SignInPage />);

    const button = signInButton();
    expect(button, 'no sign-in button rendered').not.toBeNull();
    // Not actionable: disabled, and it says what is actually happening.
    expect(button?.disabled).toBe(true);
    expect(page.text()).toContain('Connecting to Pi Network...');
    expect(page.text()).not.toContain('Continue with Pi Network');

    // Even a tap that gets through must not produce the wrong message.
    button?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(mocks.toast).not.toHaveBeenCalled();
    expect(mocks.usePi.mock.results[0].value.authenticate).not.toHaveBeenCalled();
  });

  it('still says Pi Browser is required once the SDK is genuinely unavailable', async () => {
    mocks.usePi.mockReturnValue(piState({ sdkStatus: 'unavailable', isAvailable: false }));

    page = await mount(<SignInPage />);

    const button = signInButton();
    expect(button?.disabled).toBe(false);

    button?.dispatchEvent(new MouseEvent('click', { bubbles: true }));

    expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({
      title: 'Pi Browser Required',
    }));
  });
});
