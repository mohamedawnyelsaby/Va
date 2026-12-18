// @vitest-environment jsdom
//
// Defect: the sign-in button was disabled only while a login was in flight, so
// a tap in the first seconds after the page opened (SDK script still loading on
// a slow connection) toasted "Pi Browser Required / Please open this app in Pi
// Browser" to a user who was already inside Pi Browser. Show that message
// only after loading is finished and Pi Browser was not detected.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mount, type Mounted } from '../../../../../tests/render';

const mocks = vi.hoisted(() => ({
  usePi: vi.fn(),
  params: { locale: 'en' },
  replace: vi.fn(),
  push: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useParams: () => mocks.params,
  useRouter: () => ({ replace: mocks.replace, push: mocks.push }),
}));
vi.mock('next-auth/react', () => ({ signIn: vi.fn() }));
vi.mock('@/components/providers/pi-provider', () => ({ usePi: mocks.usePi }));

import SignInPage from './page';
import { clearSessionToken, setSessionToken } from '@/lib/auth/session-token-client';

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
  clearSessionToken();
  window.sessionStorage.clear();
  window.history.replaceState({}, '', '/en/auth/signin');
});

afterEach(() => {
  page?.unmount();
  page = null;
  vi.unstubAllGlobals();
  clearSessionToken();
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
    expect(page.container.querySelector('[role="alert"]')).toBeNull();
    expect(mocks.usePi.mock.results[0].value.authenticate).not.toHaveBeenCalled();
  });

  it('still says Pi Browser is required once the SDK is genuinely unavailable', async () => {
    mocks.usePi.mockReturnValue(piState({ sdkStatus: 'unavailable', isAvailable: false }));

    page = await mount(<SignInPage />);

    const button = signInButton();
    expect(button?.disabled).toBe(false);

    expect(page.container.querySelector('[role="alert"]')?.textContent).toContain('Pi Browser was not detected');
  });
});

// The defect: Pi verification succeeded, the browser refused the third-party
// session cookie, and the user was told the sign-in failed. These cover the two
// ways that now ends with a session instead.
describe('sign-in when the browser refuses the session cookie', () => {
  const piUser = { accessToken: 'pi-access-token', uid: 'pi_1', username: 'pioneer' };

  const respondTo = (body: unknown) =>
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json(body)));

  it('keeps the header session and stays on the page flow when the server says "bearer"', async () => {
    const { signIn } = await import('next-auth/react');
    vi.mocked(signIn).mockResolvedValue({ ok: true, error: undefined, status: 200, url: null } as never);
    mocks.usePi.mockReturnValue(piState({ authenticate: vi.fn().mockResolvedValue(piUser) }));
    // The verify response already handed this tab a token.
    setSessionToken('signed-session-token');
    respondTo({ user: { id: 'u1' }, via: 'bearer' });

    page = await mount(<SignInPage />);
    signInButton()?.dispatchEvent(new MouseEvent('click', { bubbles: true }));

    await vi.waitFor(() => expect(mocks.replace).toHaveBeenCalledWith('/en/dashboard'));

    // The token survives a reload in this browser: it is the only session it has.
    expect(window.localStorage.getItem('va.session-token')).toBe('signed-session-token');
    expect(page.container.querySelector('[role="alert"]')).toBeNull();
  });

  it('drops the token and hard-navigates when the cookie was kept', async () => {
    const { signIn } = await import('next-auth/react');
    vi.mocked(signIn).mockResolvedValue({ ok: true, error: undefined, status: 200, url: null } as never);
    mocks.usePi.mockReturnValue(piState({ authenticate: vi.fn().mockResolvedValue(piUser) }));
    setSessionToken('signed-session-token');
    respondTo({ user: { id: 'u1' } });
    const assign = vi.fn();
    vi.stubGlobal('location', { ...window.location, assign, search: '' });

    page = await mount(<SignInPage />);
    signInButton()?.dispatchEvent(new MouseEvent('click', { bubbles: true }));

    await vi.waitFor(() => expect(assign).toHaveBeenCalledWith('/en/dashboard'));
    expect(window.localStorage.getItem('va.session-token')).toBeNull();
  });

  it('still reports a failure when no session exists at all', async () => {
    const { signIn } = await import('next-auth/react');
    vi.mocked(signIn).mockRejectedValue(new Error('Session was not created'));
    mocks.usePi.mockReturnValue(piState({ authenticate: vi.fn().mockResolvedValue(piUser) }));
    respondTo({});

    page = await mount(<SignInPage />);
    signInButton()?.dispatchEvent(new MouseEvent('click', { bubbles: true }));

    await vi.waitFor(() =>
      expect(page?.container.querySelector('[role="alert"]')).not.toBeNull()
    );
  });
});

describe('silent resume for a stored header session', () => {
  it('returns the visitor to the page they asked for', async () => {
    setSessionToken('signed-session-token', { persist: true });
    window.history.replaceState({}, '', '/en/auth/signin?callbackUrl=%2Fen%2Fwallet');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ user: { id: 'u1' }, via: 'bearer' })));

    page = await mount(<SignInPage />);

    await vi.waitFor(() => expect(mocks.replace).toHaveBeenCalledWith('/en/wallet'));
  });

  it('does not resume with no stored token', async () => {
    window.history.replaceState({}, '', '/en/auth/signin?callbackUrl=%2Fen%2Fwallet');
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ user: { id: 'u1' } }));
    vi.stubGlobal('fetch', fetchMock);

    page = await mount(<SignInPage />);
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(mocks.replace).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('refuses to send the user to another origin through callbackUrl', async () => {
    setSessionToken('signed-session-token', { persist: true });
    window.history.replaceState({}, '', '/en/auth/signin?callbackUrl=%2F%2Fevil.example%2Fsteal');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ user: { id: 'u1' } })));

    page = await mount(<SignInPage />);
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(mocks.replace).not.toHaveBeenCalled();
  });
});
