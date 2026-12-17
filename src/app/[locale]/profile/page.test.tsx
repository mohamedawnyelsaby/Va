// @vitest-environment jsdom
//
// /profile gave every signed-in user a "Gold Member" badge and "0 points".
// There is no loyalty table in prisma/schema.prisma and nothing that awards
// points, so that status was invented. This checks it stays gone and that the
// page still shows what the account really knows.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mount, type Mounted } from '../../../../tests/render';

const mocks = vi.hoisted(() => ({ useSession: vi.fn() }));

vi.mock('next-auth/react', () => ({
  useSession: mocks.useSession,
  signOut: vi.fn(),
}));

import ProfilePage from './page';

let page: Mounted | null = null;

const params = Promise.resolve({ locale: 'en' });

beforeEach(() => {
  mocks.useSession.mockReturnValue({ data: null, status: 'unauthenticated' });
});

afterEach(() => {
  page?.unmount();
  page = null;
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

  it('links the menu to the real account pages', async () => {
    page = await mount(<ProfilePage params={params} />, () => document.body.textContent!.includes('Guest Traveler'));

    const hrefs = [...page.container.querySelectorAll('a')].map(a => a.getAttribute('href'));
    expect(hrefs).toContain('/en/bookings');
    expect(hrefs).toContain('/en/wallet');
    expect(hrefs).toContain('/en/favorites');
  });
});
