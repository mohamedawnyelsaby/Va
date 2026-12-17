// tests/render.tsx
//
// A small mount helper for the page tests. The repo's other component tests
// use renderToStaticMarkup, which never runs effects, so it cannot see what a
// page renders after its session and fetches resolve. This mounts the page in
// jsdom with react-dom/client and flushes the promise chain inside act().
//
// It deliberately uses no DOM query library: @testing-library/react is in
// package.json but its @testing-library/dom peer is not, so importing it
// fails. text() over the container is enough for what these tests check.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

export interface Mounted {
  container: HTMLElement;
  /** Normalised text of everything currently rendered. */
  text: () => string;
  unmount: () => void;
}

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

/** Let pending promises, effects and re-renders settle. */
export async function flush(): Promise<void> {
  await act(async () => { await sleep(0); });
}

/** Mount a component and wait until `check` sees what it expects. */
export async function mount(
  element: React.ReactElement,
  check?: () => boolean,
  timeoutMs = 2000,
): Promise<Mounted> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  let root: Root | undefined;

  await act(async () => {
    root = createRoot(container);
    root.render(element);
  });

  const mounted: Mounted = {
    container,
    text: () => (container.textContent ?? '').replace(/\s+/g, ' ').trim(),
    unmount: () => {
      act(() => { root?.unmount(); });
      container.remove();
    },
  };

  if (check) {
    const deadline = Date.now() + timeoutMs;
    while (!check()) {
      if (Date.now() > deadline) {
        throw new Error(`timed out waiting for the page to settle; it rendered: ${mounted.text()}`);
      }
      await flush();
    }
  }

  return mounted;
}
