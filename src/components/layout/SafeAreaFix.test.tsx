// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it } from 'vitest';
import SafeAreaFix from './SafeAreaFix';

it('keeps the reserved space when <html> loses its attributes', async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  window.history.replaceState(null, '', '/?safeb=48');
  const root = createRoot(document.createElement('div'));
  await act(async () => root.render(<SafeAreaFix />));
  document.documentElement.removeAttribute('style');
  expect(document.getElementById('va-safe-b')?.textContent).toContain('--safe-b-fallback:48px');
  act(() => root.unmount());
});
