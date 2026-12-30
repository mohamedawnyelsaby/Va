// @vitest-environment jsdom
//
// FE-23: three footer links led nowhere useful.
//
// "Blog" opened a page whose whole content was "Coming Soon", and "Careers" and
// "Press" were pages nobody keeps current. A footer is a promise that the thing
// is there; the three entries are gone from it. The pages themselves stay, so
// the URLs still resolve.
//
// The assertion is the general one rather than a list of three: every link the
// footer renders must point at a page that exists under src/app/[locale]/.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { mount, type Mounted } from '../../../tests/render';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useParams: () => ({ locale: 'en' }),
  usePathname: () => '/en',
}));

import { Footer } from './footer';

let mounted: Mounted | null = null;

afterEach(() => {
  mounted?.unmount();
  mounted = null;
});

describe('the footer', () => {
  it('only links to pages that exist', async () => {
    mounted = await mount(<Footer locale="en" />);

    const hrefs = Array.from(mounted.container.querySelectorAll('a'))
      .map((a) => a.getAttribute('href') ?? '')
      .filter((href) => href.startsWith('/en'));

    expect(hrefs.length).toBeGreaterThan(0);

    const missing: string[] = [];
    for (const href of hrefs) {
      const slug = href.replace(/^\/en\/?/, '').split(/[?#]/)[0];
      if (!slug) {continue;}
      const page = join(process.cwd(), 'src/app/[locale]', slug, 'page.tsx');
      if (!existsSync(page)) {missing.push(href);}
    }
    expect(missing).toEqual([]);
  });

  it('no longer offers the blog, careers or press', async () => {
    mounted = await mount(<Footer locale="en" />);
    const hrefs = Array.from(mounted.container.querySelectorAll('a')).map((a) => a.getAttribute('href') ?? '');

    expect(hrefs).not.toContain('/en/blog');
    expect(hrefs).not.toContain('/en/careers');
    expect(hrefs).not.toContain('/en/press');
  });
});
