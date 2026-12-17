// src/components/providers/pi-provider.test.tsx
//
// Defect: inside Pi Browser on a slow connection, sign-in told the user to
// "open this app in Pi Browser" while they were already in it. The provider
// polled window.Pi five times at 300ms and then set sdkStatus to 'unavailable'
// for good, so an SDK arriving after ~1.2s was never seen. The SDK <script> is
// injected by next/script after hydration (layout.tsx:158), so on a slow mobile
// network a late arrival is the normal case, not the edge case.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { act } from 'react';
import { mount, type Mounted } from '../../../tests/render';
import { PiProvider, usePi } from './pi-provider';

const PI_SDK_SRC = 'https://sdk.minepi.com/pi-sdk.js';

function Probe() {
  const { sdkStatus, isAvailable } = usePi();
  return <span>{`${sdkStatus}:${isAvailable}`}</span>;
}

function fakeSdk() {
  return {
    init: vi.fn(),
    authenticate: vi.fn(),
    createPayment: vi.fn(),
    openShareDialog: vi.fn(),
  };
}

function setWindowPi(sdk: ReturnType<typeof fakeSdk> | undefined) {
  (window as { Pi?: unknown }).Pi = sdk;
}

/** next/script inserts the element itself; jsdom never fetches it. */
function injectSdkScript(): HTMLScriptElement {
  const script = document.createElement('script');
  script.src = PI_SDK_SRC;
  document.head.appendChild(script);
  return script;
}

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

async function waitFor(check: () => boolean, timeoutMs = 2000, label = 'condition') {
  const deadline = Date.now() + timeoutMs;
  while (!check()) {
    if (Date.now() > deadline) {
      throw new Error(`timed out waiting for ${label}`);
    }
    await act(async () => { await sleep(20); });
  }
}

afterEach(() => {
  setWindowPi(undefined);
  document.head.querySelectorAll(`script[src="${PI_SDK_SRC}"]`).forEach(script => script.remove());
});

describe('PiProvider survives a slow SDK load', () => {
  it('reaches available when the SDK script loads five seconds after mount', async () => {
    const sdk = fakeSdk();
    let mounted: Mounted | undefined;
    try {
      mounted = await mount(<PiProvider><Probe /></PiProvider>);
      expect(mounted.text()).toBe('initializing:false');

      // The tag appears late, and the network takes five seconds to fill it.
      const script = injectSdkScript();
      await act(async () => { await sleep(5000); });

      // It must still be waiting, not given up: the old code was 'unavailable'
      // from about 1.2s onwards and never recovered.
      expect(mounted.text()).toBe('initializing:false');

      setWindowPi(sdk);
      await act(async () => { script.dispatchEvent(new Event('load')); });

      // The load event itself must initialise, not the next 300ms poll tick:
      // checked before any further timer could run.
      expect(mounted.text()).toBe('available:true');

      await waitFor(() => mounted?.text() === 'available:true', 2000, 'the SDK to be initialised');
      expect(sdk.init).toHaveBeenCalledTimes(1);
    } finally {
      mounted?.unmount();
    }
  }, 20000);

  it('gives up with unavailable when the SDK never arrives, and stops waiting', async () => {
    // Fake timers so the whole retry window runs in one go; this test is the
    // guard against the fix turning the bounded retry into an endless one.
    vi.useFakeTimers();
    let mounted: Mounted | undefined;
    try {
      mounted = await mount(<PiProvider><Probe /></PiProvider>);
      expect(mounted.text()).toBe('initializing:false');

      await act(async () => { await vi.advanceTimersByTimeAsync(26_000); });

      // The user is told, instead of a spinner that never resolves.
      expect(mounted.text()).toBe('unavailable:false');
      // Nothing is still ticking: no interval, no pending give-up timer.
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      mounted?.unmount();
      vi.useRealTimers();
    }
  }, 20000);

  it('initialises immediately when the SDK is already loaded, and only once', async () => {
    const sdk = fakeSdk();
    setWindowPi(sdk);
    // Already in the page and already loaded when the provider mounts.
    const script = injectSdkScript();

    const mounted = await mount(<PiProvider><Probe /></PiProvider>);
    try {
      expect(mounted.text()).toBe('available:true');
      expect(sdk.init).toHaveBeenCalledTimes(1);

      // A load event plus several fallback ticks must not initialise again.
      await act(async () => { script.dispatchEvent(new Event('load')); });
      await act(async () => { await sleep(700); });

      expect(sdk.init).toHaveBeenCalledTimes(1);
      expect(mounted.text()).toBe('available:true');
    } finally {
      mounted.unmount();
    }
  });
});
