// @vitest-environment node
//
// PI-10: the Pi SDK script was rendered in the body with strategy
// "afterInteractive", so it arrived after hydration. Inside Pi Browser on a slow
// connection that is exactly the window where sign-in said "Pi Browser was not
// detected" while the SDK was still on its way.
//
// The assertion is on the rendered element tree - which element the Script sits
// inside, and with which strategy - not on the file's text.
import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ReactNode } from 'react';

vi.mock('next/font/local', () => ({
  default: () => ({ variable: 'font-x', className: 'font-x' }),
}));
vi.mock('@vercel/analytics/next', () => ({ Analytics: () => null }));
// next/script's own component keeps the src in its own props shape; the mock
// renders a plain <script> so the tree can be walked by src and strategy.
vi.mock('next/script', () => ({
  default: (props: { src?: string; strategy?: string }) => <script {...props} />,
}));
vi.mock('@/components/providers', () => ({
  Providers: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock('@/components/layout/navbar', () => ({ Navbar: () => null }));
vi.mock('@/components/layout/footer', () => ({ Footer: () => null }));
vi.mock('@/components/layout/BottomNav', () => ({ BottomNav: () => null }));
vi.mock('@/components/layout/SafeAreaFix', () => ({ default: () => null }));
vi.mock('@/components/layout/ThemeColorSync', () => ({ default: () => null }));
vi.mock('@/components/ui/GoldenCursorTrail', () => ({ default: () => null }));

import LocaleLayout from './layout';

async function render(): Promise<{ head: string; body: string }> {
  const tree = await LocaleLayout({
    children: <div />,
    params: Promise.resolve({ locale: 'en' }),
  });
  const html = renderToStaticMarkup(tree as ReactNode);
  const [head, ...rest] = html.split('</head>');
  return { head, body: rest.join('</head>') };
}

describe('the Pi SDK script', () => {
  it('loads from the head before interaction', async () => {
    const { head } = await render();

    expect(head).toContain('sdk.minepi.com/pi-sdk.js');
    expect(head).toContain('strategy="beforeInteractive"');
  });

  it('is not also rendered in the body', async () => {
    const { body } = await render();

    expect(body).not.toContain('sdk.minepi.com/pi-sdk.js');
  });
});
