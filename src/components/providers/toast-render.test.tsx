// @vitest-environment jsdom
//
// A toast library bump is not proved by tsc. The suites that mount the provider
// mock sonner, so they prove the props are passed, not that a toast appears or
// what it is put inside.
//
// FE-12's axe finding was the element sonner renders its toasts into: an <ol>
// with children that are not list items, which announces an empty list. sonner
// 1.3.1 renders that <ol>; 2.0.8 renders a <section aria-label="Notifications">.
// This case calls toast() for real and asserts both halves: the message is in
// the document, and the container is not a list.
import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { toast } from 'sonner';
import ToastProvider from './toast-provider';

let root: Root | null = null;

beforeAll(() => {
  // jsdom ships neither, and sonner reads both when it mounts.
  if (!window.matchMedia) {
    window.matchMedia = ((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;
  }
  if (!globalThis.ResizeObserver) {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
  }
});

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  document.body.innerHTML = '';
});

describe('a toast', () => {
  it('renders its message, and the container it lands in is not a list', async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);

    await act(async () => {
      root!.render(<ToastProvider dir="rtl" />);
    });
    await act(async () => {
      toast('Booking confirmed');
    });
    // sonner mounts the toast a tick after toast() is called.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 100));
    });

    expect(document.body.textContent, 'the toast message never reached the document').toContain(
      'Booking confirmed'
    );

    const container = document.querySelector('[data-sonner-toaster]');
    expect(container, 'sonner rendered no container to hold the toast').not.toBeNull();
    // What axe's `list` rule actually asks: a list contains list items. sonner
    // 1.3.1 puts role="status" on each <li>, which takes the list item role away
    // and is what the FE-12 finding named; 2.0.8 leaves the <li> a list item and
    // moves the live region inside it.
    for (const child of Array.from(container!.children)) {
      expect(child.tagName, `the toaster container holds a <${child.tagName.toLowerCase()}>`).toBe('LI');
      const role = child.getAttribute('role');
      expect(
        role === null || role === 'listitem',
        `a toast is a <li role="${role}">, so the container is not a list of list items`
      ).toBe(true);
    }
  });
});
