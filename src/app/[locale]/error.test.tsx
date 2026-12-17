// @vitest-environment jsdom
// PATH: src/app/[locale]/error.test.tsx
//
// The old boundary printed the raw error and spoke only English. These tests
// hold the replacement to the opposite: the site's own language, no internal
// error text on screen, and a working way out.
//
// Rendered with react-dom/client directly: @testing-library/dom is not a
// dependency of this repo, and adding one is out of scope.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

const state = { pathname: '/en/hotels' };

vi.mock('next/navigation', () => ({ usePathname: () => state.pathname }));
vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

import LocaleError from './error';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SECRET = 'connect ECONNREFUSED 10.0.0.7:5432 while querying Booking';

let container: HTMLDivElement;
let root: Root;

async function mount(digest?: string): Promise<ReturnType<typeof vi.fn>> {
  const reset = vi.fn();
  const error = Object.assign(new Error(SECRET), digest ? { digest } : {});
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(<LocaleError error={error} reset={reset} />);
  });
  return reset;
}

const text = () => container.textContent ?? '';
const find = (selector: string, label: string) =>
  [...container.querySelectorAll<HTMLElement>(selector)].find((el) => el.textContent?.trim() === label);

describe('locale error boundary', () => {
  beforeEach(() => {
    state.pathname = '/en/hotels';
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.restoreAllMocks();
  });

  it('speaks English on an English page', async () => {
    await mount();
    expect(container.querySelector('h2')?.textContent).toBe('Something went wrong');
    expect(find('button', 'Try again')).toBeTruthy();
    expect(find('a', 'Back to home')?.getAttribute('href')).toBe('/en');
  });

  it('speaks Arabic on an Arabic page', async () => {
    state.pathname = '/ar/hotels';
    await mount();
    expect(container.querySelector('h2')?.textContent).toBe('حدث خطأ غير متوقع');
    expect(find('button', 'إعادة المحاولة')).toBeTruthy();
    expect(find('a', 'العودة للرئيسية')?.getAttribute('href')).toBe('/ar');
    expect(text()).not.toContain('Something went wrong');
  });

  it('never prints the raw error text', async () => {
    await mount('3184729513');
    expect(text()).not.toContain(SECRET);
    expect(text()).not.toContain('ECONNREFUSED');
    expect(text()).not.toContain('10.0.0.7');
  });

  it('shows the digest as a reference the support address can look up', async () => {
    await mount('3184729513');
    expect(text()).toContain('3184729513');
    expect(text()).toContain('REF');
  });

  it('shows no reference line when the server sent no digest', async () => {
    await mount();
    expect(text()).not.toContain('REF');
  });

  it('retries the segment instead of reloading the app', async () => {
    const reset = await mount();
    const button = find('button', 'Try again');
    expect(button).toBeTruthy();
    await act(async () => {
      button?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(reset).toHaveBeenCalledTimes(1);
  });

  it('offers the support address', async () => {
    await mount();
    expect(container.querySelector('a[href^="mailto:"]')).toBeTruthy();
  });

  it('still reports the error to the console for the reporting service', async () => {
    await mount();
    expect(console.error).toHaveBeenCalled();
  });
});
