// @vitest-environment jsdom
//
// The Settings action behind "sign out everywhere". Three things matter to a
// visitor: the words are in their language, the button actually ends every
// session on the server, and this device is left signed out rather than
// silently signed back in.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { flush, mount, type Mounted } from '../../../../tests/render';

const mocks = vi.hoisted(() => ({
  signOut: vi.fn(),
  params: { locale: 'en' },
  push: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useParams: () => mocks.params,
  useRouter: () => ({ push: mocks.push, replace: mocks.push }),
}));
vi.mock('next-auth/react', () => ({ signOut: mocks.signOut }));

import SettingsPage from './page';
import { isSignedOutEverywhere } from '@/lib/auth/sign-out-marker';

const account = {
  id: 'u1',
  email: 'u1@pi.network',
  name: 'pioneer',
  piUsername: 'pioneer',
  piWalletId: 'uid-1',
  piBalance: 0,
  preferences: { language: 'en' },
};

const respond = (body: unknown, status = 200) =>
  ({ ok: status >= 200 && status < 300, status, json: async () => body } as unknown as Response);

let page: Mounted | null = null;

const render = (locale: string, waitFor: string) =>
  mount(<SettingsPage />, () => document.body.textContent!.includes(waitFor));

const buttonLabelled = (label: string) =>
  Array.from(page?.container.querySelectorAll('button') ?? []).find(
    (b) => (b.textContent ?? '').trim() === label
  ) ?? null;

beforeEach(() => {
  mocks.params.locale = 'en';
  mocks.signOut.mockResolvedValue(undefined);
  window.sessionStorage.clear();
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) =>
      Promise.resolve(url === '/api/user' ? respond(account) : respond({ sessionVersion: 1 }))
    )
  );
});

afterEach(() => {
  page?.unmount();
  page = null;
  window.sessionStorage.clear();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('the "sign out everywhere" action', () => {
  it('is offered in English, and says it ends this session too', async () => {
    page = await render('en', 'Sign out everywhere');
    expect(buttonLabelled('Sign out everywhere')).not.toBeNull();
    expect(page.text()).toContain('this one included');
  });

  it('is offered in Arabic', async () => {
    mocks.params.locale = 'ar';
    page = await render('ar', 'تسجيل الخروج من كل مكان');
    expect(buttonLabelled('تسجيل الخروج من كل مكان')).not.toBeNull();
    expect(page.text()).toContain('بما في ذلك هذا الجهاز');
  });

  it('ends every session on the server, then signs this device out and marks it', async () => {
    page = await render('en', 'Sign out everywhere');

    const button = buttonLabelled('Sign out everywhere');
    expect(button).not.toBeNull();

    await act(async () => {
      button!.click();
    });
    await flush();

    const fetchMock = globalThis.fetch as unknown as { mock: { calls: [string, RequestInit?][] } };
    const call = fetchMock.mock.calls.find(([url]) => url === '/api/auth/sign-out-everywhere');
    expect(call).toBeTruthy();
    expect(call![1]?.method).toBe('POST');

    // This device goes too, and the marker keeps the sign-in page from
    // resuming silently for the rest of the visit.
    expect(isSignedOutEverywhere()).toBe(true);
    expect(mocks.signOut).toHaveBeenCalled();
  });

  it('changes nothing on this device when the server refuses', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) =>
        Promise.resolve(url === '/api/user' ? respond(account) : respond({ error: 'nope' }, 500))
      )
    );
    page = await render('en', 'Sign out everywhere');

    const button = buttonLabelled('Sign out everywhere');
    await act(async () => {
      button!.click();
    });
    await flush();

    expect(isSignedOutEverywhere()).toBe(false);
    expect(mocks.signOut).not.toHaveBeenCalled();
    expect(page.text()).toContain('Could not sign out everywhere');
  });
});
