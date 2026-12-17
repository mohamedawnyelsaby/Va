// tests/render-page.tsx
//
// Renders a client page the way a browser does: a real DOM, effects run, and
// the fetch() they await has settled before assertions run. Small on purpose —
// it uses react-dom and React's own act(), so no extra test dependency is
// needed.
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { ReactElement } from 'react';

declare global {
  // React 19 checks this to know a render is wrapped in act().
  var IS_REACT_ACT_ENVIRONMENT: boolean | undefined;
}

export interface RenderedPage {
  container: HTMLDivElement;
  unmount: () => void;
}

export async function renderPage(element: ReactElement): Promise<RenderedPage> {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;

  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);

  await act(async () => {
    root.render(element);
  });
  // A second turn so state updates queued by resolved fetch() promises land.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

  return {
    container,
    unmount: () => {
      act(() => {
        root.unmount();
      });
      container.remove();
    },
  };
}
