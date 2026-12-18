// @vitest-environment jsdom
//
// DEFECT: in a browser that refuses the third-party session cookie, signing in
// succeeded, the token was persisted, the dashboard was opened... and it showed
// its signed-out state. SessionProvider had fetched /api/auth/session before
// that token existed and kept the answer ("signed out") for as long as it
// stayed mounted, so every page that gates on useSession believed it, however
// often /api/auth/session was asked again.
//
// These mount the real SessionProvider - the providers that need a browser are
// pass-throughs - and watch what a page gated on useSession actually sees.
// next-auth v4 has no call that refreshes the provider of the tab that calls
// it: update() returns early while its own session is null, and getSession()
// broadcasts over localStorage, which is never delivered to the document that
// wrote it. So the sign-in flow asks for a new provider instead, with the event
// below (raised by src/lib/auth/session-refresh.ts).
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, type ReactNode } from 'react';
import { useSession } from 'next-auth/react';
import { mount, type Mounted } from '../../../tests/render';
import { clearSessionToken, setSessionToken } from '@/lib/auth/session-token-client';

vi.mock('./theme-provider', () => ({ ThemeProvider: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock('./query-provider', () => ({ QueryProvider: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock('./pi-provider', () => ({ PiProvider: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock('./i18n-provider', () => ({ I18nProvider: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock('sonner', () => ({ Toaster: () => null }));

import { Providers } from './index';

/** Stands in for a page like the dashboard: it renders what useSession says. */
function GatedPage() {
  const { status, data } = useSession();
  const name = (data?.user as { name?: string } | undefined)?.name;
  return <span data-probe>{`${status}${name ? `:${name}` : ''}`}</span>;
}

const settled = (needle: string) => () => (document.body.textContent ?? '').includes(needle);

let page: Mounted | null = null;

beforeEach(() => {
  clearSessionToken();
  window.localStorage.clear();
});

afterEach(() => {
  page?.unmount();
  page = null;
  vi.unstubAllGlobals();
  clearSessionToken();
  vi.clearAllMocks();
});

describe('a page gated on useSession, after the header session is persisted', () => {
  it('shows the account instead of the signed-out state', async () => {
    // Before the sign-in: the server has no session for this browser. After it:
    // the same request, now carrying the token, answers with the account.
    let signedIn = false;
    const fetchMock = vi.fn(() =>
      Promise.resolve(Response.json(signedIn ? { user: { name: 'Mona' }, expires: '2099-01-01' } : {}))
    );
    vi.stubGlobal('fetch', fetchMock);

    page = await mount(
      <Providers locale="en"><GatedPage /></Providers>,
      settled('unauthenticated')
    );
    expect(page.text()).toBe('unauthenticated');
    const callsBeforeSignIn = fetchMock.mock.calls.length;

    // What the sign-in page does once the server has confirmed the session.
    signedIn = true;
    setSessionToken('signed-session-token', { persist: true });
    await act(async () => {
      window.dispatchEvent(new Event('va:session-refresh'));
    });

    await vi.waitFor(() => expect(page?.text()).toBe('authenticated:Mona'));
    expect(fetchMock.mock.calls.length).toBeGreaterThan(callsBeforeSignIn);
  });

  it('keeps the signed-out state when nothing announces a new credential', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(Response.json({})));
    vi.stubGlobal('fetch', fetchMock);

    page = await mount(
      <Providers locale="en"><GatedPage /></Providers>,
      settled('unauthenticated')
    );

    // The token alone changes nothing: the provider is what the pages read.
    await act(async () => {
      setSessionToken('signed-session-token', { persist: true });
      await new Promise((resolve) => setTimeout(resolve, 50));
    });

    expect(page.text()).toBe('unauthenticated');
  });
});
