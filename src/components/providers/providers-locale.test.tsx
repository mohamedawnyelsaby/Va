// @vitest-environment node
//
// Defect: the toast and modal providers were mounted beside the locale wrapper
// instead of inside it (providers/index.tsx:30), so in Arabic every toast came
// out left-to-right, on the wrong side of the screen, in the wrong font — the
// toast library puts its own sans-serif stack on its container.
//
// The providers that need a browser are replaced with pass-throughs, and the
// toast library with a probe that records the props it was given, so the test
// can watch the locale wiring itself.
import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'fs';
import { join } from 'path';
import { createRequire } from 'module';
import type { ReactNode } from 'react';

// jsdom is installed but ships no type declarations (there is no @types/jsdom in
// this project), so only the three DOM calls this test makes are declared here.
interface TestElement {
  getAttribute(name: string): string | null;
  closest(selector: string): TestElement | null;
  contains(other: TestElement | null): boolean;
}
const { JSDOM } = createRequire(import.meta.url)('jsdom') as {
  JSDOM: new (html: string) => { window: { document: { querySelector(selector: string): TestElement | null } } };
};

vi.mock('next-auth/react', () => ({
  SessionProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock('./theme-provider', () => ({
  ThemeProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock('./query-provider', () => ({
  QueryProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock('./pi-provider', () => ({
  PiProvider: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
vi.mock('./i18n-provider', () => ({
  I18nProvider: ({ children, locale }: { children: ReactNode; locale: string }) => (
    <div data-testid="i18n" data-locale={locale}>{children}</div>
  ),
}));
vi.mock('sonner', () => ({
  Toaster: (props: {
    dir?: string;
    position?: string;
    toastOptions?: { style?: { fontFamily?: string } };
  }) => (
    <div
      data-testid="toaster"
      data-dir={props.dir}
      data-position={props.position}
      data-font={props.toastOptions?.style?.fontFamily}
    />
  ),
}));

import { Providers } from './index';

function render(locale: string) {
  const html = renderToStaticMarkup(
    <Providers locale={locale}>
      <p data-testid="page">محتوى الصفحة</p>
    </Providers>
  );
  return new JSDOM(`<!doctype html><html><body>${html}</body></html>`).window.document;
}

describe('providers follow the page locale', () => {
  it('mounts the toast surface inside the Arabic locale scope, facing right to left', () => {
    const doc = render('ar');
    const toaster = doc.querySelector('[data-testid="toaster"]');
    const page = doc.querySelector('[data-testid="page"]');

    expect(toaster, 'no toast surface rendered').not.toBeNull();
    const scope = toaster?.closest('[lang="ar"][dir="rtl"]');
    expect(scope, 'toaster mounted outside the Arabic locale scope').not.toBeNull();
    // the page and the overlay share the one scope, so they cannot disagree
    expect(scope?.contains(page)).toBe(true);

    expect(toaster?.getAttribute('data-dir')).toBe('rtl');
    // sonner positions itself with physical left/right, so the corner flips too
    expect(toaster?.getAttribute('data-position')).toBe('top-left');
    // and it must not keep its own sans-serif stack on an Arabic page
    expect(toaster?.getAttribute('data-font')).toBe('var(--app-font)');
  });

  it('leaves English exactly where it was', () => {
    const doc = render('en');
    const toaster = doc.querySelector('[data-testid="toaster"]');

    const scope = toaster?.closest('[lang="en"][dir="ltr"]');
    expect(scope, 'toaster mounted outside the English locale scope').not.toBeNull();
    expect(scope?.contains(doc.querySelector('[data-testid="page"]'))).toBe(true);
    expect(toaster?.getAttribute('data-dir')).toBe('ltr');
    expect(toaster?.getAttribute('data-position')).toBe('top-right');
  });

  it('gives the i18n provider the real locale instead of the old hard-coded default', () => {
    expect(render('ar').querySelector('[data-testid="i18n"]')?.getAttribute('data-locale')).toBe('ar');
  });

  it('resolves an unknown locale to English rather than rendering a broken one', () => {
    const doc = render('fr');
    expect(doc.querySelector('[data-testid="toaster"]')?.closest('[lang="en"]')).not.toBeNull();
    expect(doc.querySelector('[data-testid="i18n"]')?.getAttribute('data-locale')).toBe('en');
  });

  it('mounts the modal provider inside the same scope as the toasts', () => {
    const source = readFileSync(join(process.cwd(), 'src/components/providers/index.tsx'), 'utf8');
    const scope = source.indexOf('className="locale-scope"');
    const modal = source.indexOf('<ModalProvider />');
    const toaster = source.indexOf('<ToastProvider');

    expect(scope).toBeGreaterThan(-1);
    expect(modal, 'ModalProvider is not rendered inside the locale scope').toBeGreaterThan(scope);
    expect(toaster, 'ToastProvider is not rendered inside the locale scope').toBeGreaterThan(scope);
  });
});
