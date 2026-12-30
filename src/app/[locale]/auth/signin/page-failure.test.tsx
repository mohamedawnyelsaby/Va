import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount, type Mounted } from '../../../../../tests/render';
import { PiProvider } from '@/components/providers/pi-provider';
import SignInPage from './page';

const m = vi.hoisted(() => ({ locale: 'en', signIn: vi.fn(), getSession: vi.fn() }));
vi.mock('next/navigation', () => ({
  useParams: () => ({ locale: m.locale }),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));
vi.mock('next-auth/react', () => ({ signIn: m.signIn, getSession: m.getSession }));
vi.mock('@/lib/logger', () => ({ logger: { log: vi.fn(), error: vi.fn(), warn: vi.fn() } }));

const sdk = {
  init: vi.fn(), authenticate: vi.fn(), createPayment: vi.fn(), openShareDialog: vi.fn(),
};
const network = vi.fn();
let page: Mounted | undefined;

beforeEach(() => {
  vi.resetAllMocks();
  m.locale = 'en';
  m.getSession.mockResolvedValue({ user: { id: 'p1' } });
  window.Pi = sdk;
  sdk.authenticate.mockResolvedValue({ accessToken: 'test-token', user: { uid: 'p1', username: 'alice' } });
  network.mockResolvedValue(new Response(JSON.stringify({ verified: true }), { status: 200 }));
  vi.stubGlobal('fetch', network);
});

/**
 * Stand in for Pi Browser. Its own user agent is one of the two signals the
 * sign-in page uses to decide whether Pi.authenticate() can answer at all.
 */
function pretendPiBrowser(userAgent: string | null): void {
  if (userAgent === null) {
    delete (window.navigator as unknown as Record<string, unknown>).userAgent;
    return;
  }
  Object.defineProperty(window.navigator, 'userAgent', { value: userAgent, configurable: true });
}

afterEach(() => {
  page?.unmount();
  page = undefined;
  pretendPiBrowser(null);
  localStorage.clear();
  window.history.replaceState(null, '', '/');
  delete window.Pi;
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

async function show() {
  page = await mount(<PiProvider><SignInPage /></PiProvider>);
  return page;
}

async function click(view: Mounted) {
  const button = view.container.querySelector('button')!;
  await act(async () => { button.click(); });
}

function expectReason(view: Mounted, reason: string, retry = 'Try again') {
  const alert = view.container.querySelector('[role="alert"]');
  const button = view.container.querySelector('button');
  expect(alert?.textContent).toBe(reason);
  expect(alert!.compareDocumentPosition(button!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(button?.textContent).toContain(retry);
  expect(button?.disabled).toBe(false);
}

const tokenMessage = 'Pi Network could not verify your sign-in. Start a new sign-in in Pi Browser.';
const serverMessage = 'Va Travel could not finish signing you in. Check your connection and try again.';

describe('Pi sign-in failure and retry', () => {
  it('says Pi Browser is not detected if the SDK never appears', async () => {
    vi.useFakeTimers();
    delete window.Pi;
    const view = await show();
    await act(async () => { await vi.advanceTimersByTimeAsync(25_000); });
    expectReason(view, 'Pi Browser was not detected. Open Va Travel in Pi Browser to sign in.');
  });

  it('shows a failed asynchronous Pi SDK initialization', async () => {
    sdk.init.mockRejectedValue(new Error('initialization detail must stay out of the UI'));
    // The old provider never handles the rejected init promise. Attach a
    // handler in the mock so the regression is reported as an assertion.
    const fail = sdk.init.getMockImplementation()!;
    sdk.init.mockImplementation(() => { const pending = fail(); void pending.catch(() => {}); return pending; });
    const view = await show();
    expectReason(view, 'The Pi sign-in system could not start. Reload this page in Pi Browser.');
  });

  it('does not spin forever if asynchronous SDK initialization hangs', async () => {
    vi.useFakeTimers();
    sdk.init.mockImplementation(() => new Promise(() => {}));
    const view = await show();
    await act(async () => { await vi.advanceTimersByTimeAsync(25_000); });
    expectReason(view, 'The Pi sign-in system could not start. Reload this page in Pi Browser.');
  });

  it('shows cancelled consent and lets a Pioneer retry', async () => {
    sdk.authenticate.mockRejectedValueOnce(new Error('User consent cancelled'));
    m.signIn.mockResolvedValue({ ok: true, error: 'PiVerifyFailed' });
    const view = await show();
    await click(view);
    expectReason(view, 'You cancelled Pi sign-in. You can start it again when you are ready.');
    // PI-2: the provider reads the catalogue flag before it asks Pi for scopes,
    // so one GET /api/hotels is expected here. What must not happen is a call to
    // the sign-in verify route: a cancelled consent does no server-side work.
    expect(
      network.mock.calls.filter(([url]) => String(url).includes('/api/auth/'))
    ).toEqual([]);
    await click(view);
    expectReason(view, tokenMessage);
  });

  it('shows that Pi could not verify the token', async () => {
    network.mockResolvedValue(new Response(JSON.stringify({ code: 'PiVerifyFailed' }), { status: 401 }));
    const view = await show();
    await click(view);
    expectReason(view, tokenMessage);
    expect(m.signIn).not.toHaveBeenCalled();
  });

  it('lists possible checks without diagnosing KYC when the SDK hides the cause', async () => {
    m.locale = 'ar';
    sdk.authenticate.mockRejectedValue(new Error('Authentication failed.'));
    const view = await show();
    await click(view);
    expectReason(view, 'أعِد فتح Va Travel في متصفح Pi لتحديث جلسة المتصفح. قد لا يكون حساب Pi مؤهلاً لاستخدام هذا التطبيق. ربما لم تتمكّن شبكة Pi من التحقق من رمز تسجيل الدخول.', 'حاول مرة أخرى');
    expect(network).not.toHaveBeenCalled();
  });

  it('shows Pi service unavailability separately from token rejection', async () => {
    network.mockResolvedValue(new Response(JSON.stringify({ code: 'PiServiceUnavailable' }), { status: 503 }));
    const view = await show();
    await click(view);
    expectReason(view, 'Pi Network is not responding right now. Try again in a moment.');
  });

  it('shows the Va network or server failure without exposing debug details', async () => {
    network.mockRejectedValue(new Error('private network diagnostics'));
    window.history.replaceState(null, '', '/en/auth/signin?debug=1');
    const view = await show();
    await click(view);
    expectReason(view, serverMessage);
    expect(view.text()).not.toContain('private network diagnostics');
  });

  it('does not mislabel a deactivated Va account as a Pi KYC failure', async () => {
    network.mockResolvedValue(new Response(JSON.stringify({ code: 'AccountInactive' }), { status: 403 }));
    const view = await show();
    await click(view);
    expectReason(view, 'Your Va Travel account is inactive. Contact Va Travel support.');
  });

  it('uses a safe fallback for unexpected NextAuth errors even in debug mode', async () => {
    m.signIn.mockResolvedValue({ ok: false, error: 'unexpected database diagnostics' });
    window.history.replaceState(null, '', '/en/auth/signin?debug=1');
    const view = await show();
    await click(view);
    expectReason(view, serverMessage);
    expect(view.text()).not.toContain('unexpected database diagnostics');
  });

  it('says when the browser did not keep the session', async () => {
    m.signIn.mockResolvedValue({ ok: true });
    network.mockResolvedValueOnce(new Response(JSON.stringify({ verified: true }), { status: 200 }));
    network.mockResolvedValueOnce(new Response(JSON.stringify({}), { status: 200 }));
    const view = await show();
    await click(view);
    expectReason(view, 'Your browser did not keep you signed in. Reopen Va Travel in Pi Browser and try again.');
  });

  it('shows a timeout as a timeout without guessing a KYC failure', async () => {
    vi.useFakeTimers();
    // Inside Pi Browser a hang is a real hang, and 40 s is the budget.
    pretendPiBrowser('Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 PiBrowser/2.1');
    sdk.authenticate.mockImplementation(() => new Promise(() => {}));
    const view = await show();
    await click(view);
    await act(async () => { await vi.advanceTimersByTimeAsync(40_000); });
    expectReason(view, 'Pi sign-in took too long. Check your connection and try again.');
  });

  // The defect: outside Pi Browser the web SDK loads, so the page looked ready
  // and Pi.authenticate() was called - and never answered. Forty seconds of
  // "Connecting... 1/2" later the visitor was told to check a connection that
  // was never the problem.
  it('says Va must be opened in Pi Browser within a few seconds, not that the connection is slow', async () => {
    vi.useFakeTimers();
    sdk.authenticate.mockImplementation(() => new Promise(() => {}));
    const view = await show();
    await click(view);

    // A few seconds in, the plain answer - while Pi is still being asked.
    await act(async () => { await vi.advanceTimersByTimeAsync(5_000); });
    expect(view.container.querySelector('[role="alert"]')?.textContent)
      .toBe('Pi Browser was not detected. Open Va Travel in Pi Browser to sign in.');

    // And it ends: no endless "Connecting...", the button comes back.
    await act(async () => { await vi.advanceTimersByTimeAsync(40_000); });
    expectReason(view, 'Pi Browser was not detected. Open Va Travel in Pi Browser to sign in.');
  });

  // The live regression: the four-second notice used to throw the attempt away.
  // Pi's consent sheet can take longer than that, so the visitor was told Pi
  // Browser was not detected while the abandoned attempt went on to verify on
  // the server - a 200 in the logs and nothing after it.
  it('still signs in when Pi answers after the early notice', async () => {
    vi.useFakeTimers();
    sdk.authenticate.mockImplementation(() => new Promise((resolve) => {
      setTimeout(() => resolve({ accessToken: 'test-token', user: { uid: 'p1', username: 'alice' } }), 10_000);
    }));
    network
      .mockResolvedValueOnce(new Response(JSON.stringify({ verified: true, sessionToken: 'signed-token' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ user: { id: 'p1' }, via: 'bearer' }), { status: 200 }));

    const view = await show();
    await click(view);

    // The notice appears while Pi is still thinking...
    await act(async () => { await vi.advanceTimersByTimeAsync(5_000); });
    expect(view.container.querySelector('[role="alert"]')?.textContent)
      .toBe('Pi Browser was not detected. Open Va Travel in Pi Browser to sign in.');

    // ...and the answer, when it comes, still finishes the sign-in.
    await act(async () => { await vi.advanceTimersByTimeAsync(6_000); });
    expect(m.signIn).toHaveBeenCalled();
    expect(view.container.querySelector('[role="alert"]')).toBeNull();
  });

  it('does not blame the connection for a browser it cannot see inside of', async () => {
    vi.useFakeTimers();
    sdk.authenticate.mockImplementation(() => new Promise(() => {}));
    const view = await show();
    await click(view);
    await act(async () => { await vi.advanceTimersByTimeAsync(5_000); });
    expect(view.text()).not.toContain('Pi sign-in took too long');
  });
});
