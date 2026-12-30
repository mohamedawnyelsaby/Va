// @vitest-environment node
//
// React Query's devtools shipped to production: a debugging panel in the
// production bundle, and a dev dependency in `dependencies` where it is
// installed on every deploy (SEC-L2).
import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('@tanstack/react-query-devtools', () => ({
  ReactQueryDevtools: () => <div data-testid="react-query-devtools" />,
}));

import { QueryProvider } from '@/components/providers/query-provider';

afterEach(() => {
  vi.unstubAllEnvs();
});

const setNodeEnv = (value: string) => {
  vi.stubEnv('NODE_ENV', value);
};

const html = () =>
  renderToStaticMarkup(
    <QueryProvider>
      <div>child</div>
    </QueryProvider>
  );

describe('the query provider', () => {
  it('does not render the devtools in a production build', () => {
    setNodeEnv('production');

    expect(html()).not.toContain('react-query-devtools');
  });

  it('renders them in development', () => {
    setNodeEnv('development');

    expect(html()).toContain('react-query-devtools');
  });
});
