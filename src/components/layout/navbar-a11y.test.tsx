// @vitest-environment jsdom
//
// FE-11: the bell and the language pill opened panels the page never named, and
// nothing closed them from the keyboard - Escape did nothing, so a keyboard user
// who opened the notification list had to Tab to the end of the header to get out.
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

const key = async (target: Element, k: string) => {
  await act(async () => {
    target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
  });
};

const openPanel = async (label: string) => {
  mounted = await mount(<Navbar locale="en" isRTL={false} />);
  const trigger = mounted.container.querySelector(`button[aria-label="${label}"]`) as HTMLButtonElement;
  expect(trigger).not.toBeNull();
  await act(async () => { trigger.click(); });
  return { view: mounted, trigger };
};

describe('the header panels', () => {
  it('the bell names the panel it opens', async () => {
    const { view, trigger } = await openPanel('Notifications');
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(trigger.getAttribute('aria-controls')).toBe('notif-panel');
    expect(view.container.querySelector('#notif-panel')).not.toBeNull();
  });

  it('Escape closes the notification panel', async () => {
    const { view } = await openPanel('Notifications');
    const panel = view.container.querySelector('#notif-panel') as HTMLElement;
    await key(panel, 'Escape');
    expect(view.container.querySelector('#notif-panel')).toBeNull();
  });

  it('the language pill names its menu, and Escape closes it', async () => {
    const { view, trigger } = await openPanel('English');
    expect(trigger.getAttribute('aria-controls')).toBe('lang-panel');
    const panel = view.container.querySelector('#lang-panel') as HTMLElement;
    expect(panel).not.toBeNull();
    await key(panel, 'Escape');
    expect(view.container.querySelector('#lang-panel')).toBeNull();
  });
});
