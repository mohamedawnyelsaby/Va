// @vitest-environment jsdom
//
// /profile gave every signed-in user a "Gold Member" badge and "0 points".
// There is no loyalty table in prisma/schema.prisma and nothing that awards
// points, so that status was invented. This checks it stays gone and that the
// page still shows what the account really knows.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { flush, mount, type Mounted } from '../../../../tests/render';

const mocks = vi.hoisted(() => ({ useSession: vi.fn() }));

vi.mock('next-auth/react', () => ({
  useSession: mocks.useSession,
  signOut: vi.fn(),
}));

import { signOut } from 'next-auth/react';
import { setSessionToken } from '@/lib/auth/session-token-client';
import ProfilePage from './page';

let page: Mounted | null = null;

const params = Promise.resolve({ locale: 'en' });

const signedIn = () => ({
  data: { user: { name: 'Mona', email: 'mona@example.com' } },
  status: 'authenticated',
});

const signOutButton = () =>
  [...(page?.container.querySelectorAll('button') ?? [])].find(
    (button) => button.textContent?.trim() === 'Sign Out'
  ) as HTMLButtonElement | undefined;

beforeEach(() => {
  mocks.useSession.mockReturnValue({ data: null, status: 'unauthenticated' });
  window.localStorage.clear();
});

afterEach(() => {
  page?.unmount();
  page = null;
  window.localStorage.clear();
  vi.clearAllMocks();
});

describe('profile', () => {
  it('shows no invented loyalty status or points to a signed-in user', async () => {
    mocks.useSession.mockReturnValue({
      data: { user: { name: 'Mona', email: 'mona@example.com' } },
      status: 'authenticated',
    });

    page = await mount(<ProfilePage params={params} />, () => document.body.textContent!.includes('Mona'));

    const text = page.text();
    expect(text).toContain('Mona');
    expect(text).toContain('Welcome back');
    expect(text).not.toMatch(/Gold Member/i);
    expect(text).not.toMatch(/points/i);
    expect(text).not.toContain('✦');
  });

  it('still shows the guest state and a way to sign in when signed out', async () => {
    page = await mount(<ProfilePage params={params} />, () => document.body.textContent!.includes('Guest Traveler'));

    const text = page.text();
    expect(text).toContain('Guest Traveler');
    expect(text).toContain('Sign In / Register');
    expect(text).not.toMatch(/Gold Member/i);
  });

  it('signs out both transports: it drops the header token and calls signOut', async () => {
    // The defect: with a token present the handler cleared the token and
    // returned before calling signOut(), so a browser that also kept the
    // NextAuth cookie stayed signed in for the cookie's full 30-day maxAge.
    mocks.useSession.mockReturnValue(signedIn());
    setSessionToken('stored-token', { persist: true });

    page = await mount(<ProfilePage params={params} />, () => document.body.textContent!.includes('Mona'));

    const button = signOutButton();
    expect(button).toBeTruthy();
    await act(async () => {
      button!.click();
    });
    await flush();

    expect(signOut).toHaveBeenCalledWith({ callbackUrl: '/en' });
    expect(window.localStorage.getItem('va.session-token')).toBeNull();
  });

  it('links the menu to the real account pages', async () => {
    page = await mount(<ProfilePage params={params} />, () => document.body.textContent!.includes('Guest Traveler'));

    const hrefs = [...page.container.querySelectorAll('a')].map(a => a.getAttribute('href'));
    expect(hrefs).toContain('/en/bookings');
    expect(hrefs).toContain('/en/wallet');
    expect(hrefs).toContain('/en/favorites');
  });
});
