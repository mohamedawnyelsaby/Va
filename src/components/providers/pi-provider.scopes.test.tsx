// @vitest-environment jsdom
//
// PI-2 and PI-3: the scopes the app asks Pi to consent to.
//
// While the catalogue is closed the middleware refuses a booking and lists no
// hotel, so the app cannot take a payment - and must not ask for payment
// permission. `wallet_address` was never read at all.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { mount, type Mounted } from '../../../tests/render';
import { PiProvider, usePi, resetCatalogueOpenCache } from './pi-provider';

const PI_SDK_SRC = 'https://sdk.minepi.com/pi-sdk.js';

function AuthProbe() {
  const { authenticate, sdkStatus } = usePi();
  return (
    <div>
      <span>{sdkStatus}</span>
      <button onClick={() => { authenticate().catch(() => undefined); }}>sign in</button>
    </div>
  );
}

function fakeSdk() {
  return {
    init: vi.fn(),
    authenticate: vi.fn().mockResolvedValue({
      user: { uid: 'pi_1', username: 'pioneer' },
      accessToken: 'access-token',
    }),
    createPayment: vi.fn(),
    openShareDialog: vi.fn(),
  };
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** GET /api/hotels answers with this page size: 0 while the gate is closed. */
function catalogueAnswers(limit: number) {
  vi.stubGlobal('fetch', vi.fn().mockImplementation((input: RequestInfo | URL) => {
    const url = String(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
    if (url.includes('/api/hotels')) {
      return Promise.resolve(Response.json({ hotels: [], pagination: { page: 1, limit, total: 0, totalPages: 0 } }));
    }
    return Promise.resolve(Response.json({ user: null }));
  }));
}

let mounted: Mounted | null = null;

beforeEach(() => {
  resetCatalogueOpenCache();
  window.localStorage.clear();
});

afterEach(() => {
  mounted?.unmount();
  mounted = null;
  (window as { Pi?: unknown }).Pi = undefined;
  vi.unstubAllGlobals();
});

async function signInWith(sdk: ReturnType<typeof fakeSdk>) {
  (window as { Pi?: unknown }).Pi = sdk;
  const script = document.createElement('script');
  script.src = PI_SDK_SRC;
  document.head.appendChild(script);

  mounted = await mount(<PiProvider><AuthProbe /></PiProvider>);
  await vi.waitFor(() => expect(mounted!.text()).toContain('available'), { timeout: 4000 });
  await act(async () => {
    mounted!.container.querySelector('button')!.click();
  });
  await vi.waitFor(() => expect(sdk.authenticate).toHaveBeenCalled(), { timeout: 4000 });
  await act(async () => { await sleep(30); });
  return sdk.authenticate.mock.calls[0][0] as string[];
}

describe('Pi scopes', () => {
  it('asks for username only while the catalogue is closed', async () => {
    catalogueAnswers(0);
    const scopes = await signInWith(fakeSdk());
    expect(scopes).toEqual(['username']);
  });

  it('adds payments when the catalogue opens', async () => {
    catalogueAnswers(12);
    const scopes = await signInWith(fakeSdk());
    expect(scopes).toEqual(['username', 'payments']);
  });

  it('never asks for the wallet address', async () => {
    catalogueAnswers(12);
    const scopes = await signInWith(fakeSdk());
    expect(scopes).not.toContain('wallet_address');
  });
});
