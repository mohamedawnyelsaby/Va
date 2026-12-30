// @vitest-environment jsdom
//
// FE-31: the language switcher labelled Arabic with the Saudi flag and English
// with the British one. A language is not a country: Arabic is spoken in twenty-odd
// countries and the app serves none of them in particular. The names alone say
// what the option does.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { act } from 'react';
import { mount, type Mounted } from '../../../tests/render';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useParams: () => ({ locale: 'en' }),
  usePathname: () => '/en',
}));
vi.mock('@/components/providers/pi-provider', () => ({
  usePi: () => ({ isAuthenticated: false, user: null, sdkStatus: 'available' }),
}));
vi.mock('next-auth/react', () => ({ useSession: () => ({ status: 'unauthenticated' }) }));

import { Navbar } from './navbar';

let mounted: Mounted | null = null;

afterEach(() => {
  mounted?.unmount();
  mounted = null;
});

const REGIONAL_INDICATORS = /[\u{1F1E6}-\u{1F1FF}]/u;

describe('the language switcher', () => {
  it('names languages, not countries', async () => {
    mounted = await mount(<Navbar locale="en" isRTL={false} />);

    // The switcher is a menu; open it the way a visitor does.
    const trigger = mounted.container.querySelector('button[aria-label="English"]') as HTMLButtonElement;
    expect(trigger).not.toBeNull();
    await act(async () => { trigger.click(); });

    const text = mounted.container.textContent ?? '';
    expect(text).not.toMatch(REGIONAL_INDICATORS);
    expect(text).toContain('العربية');
    expect(text).toContain('English');
  });
});
