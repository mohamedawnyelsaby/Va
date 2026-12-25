// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import ThemeColorSync from './ThemeColorSync';

vi.mock('next-themes', () => ({ useTheme: () => ({ resolvedTheme: 'light' }) }));

it('puts data-theme back when the page loses it', async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const root = createRoot(document.createElement('div'));
  await act(async () => root.render(<ThemeColorSync />));
  await act(async () => document.documentElement.removeAttribute('data-theme'));
  expect(document.documentElement.getAttribute('data-theme')).toBe('light');
  act(() => root.unmount());
});

it('has a full palette even with no data-theme at all', () => {
  expect(readFileSync('src/app/globals.css', 'utf8')).toContain(':root,[data-theme="dark"]{');
});
