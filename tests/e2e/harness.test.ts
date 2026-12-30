// tests/e2e/harness.test.ts
//
// The first browser tests, and the only place in this repository where the app
// is checked as a running server rather than as a component in jsdom: the pages
// are fetched over HTTP from a build that is started against a seeded throwaway
// Postgres (tests/e2e/global-setup.ts), and a real browser renders them.
//
// What they prove: the home page answers, it renders a heading with words in it
// rather than a blank shell or an error boundary, and nothing on it is a
// critical or serious accessibility violation. Both locales run, because the Arabic page is
// where the right-to-left layout and the Arabic type work break first, and a
// page that renders in English and not in Arabic is exactly what a single-locale
// harness would miss.
//
// No page under test talks to Pi: tests/e2e/fixtures/pi-sdk.ts routes the SDK
// request to a local stub, so no real payment can be created from a test.
import { test, expect } from '@playwright/test';
import { AxeBuilder } from '@axe-core/playwright';
import { SUPPORTED_LOCALES } from '../../src/lib/i18n/locales';
import { stubPiSdk } from './fixtures/pi-sdk';

const LABELS: Record<string, string> = {
  en: 'English, left-to-right',
  ar: 'Arabic, right-to-left',
};

for (const locale of SUPPORTED_LOCALES) {
  test(`the home page renders and has no critical accessibility violations (${LABELS[locale] ?? locale})`, async ({
    page,
  }) => {
    await stubPiSdk(page);

    const response = await page.goto(`/${locale}`);
    expect(response?.status(), `GET /${locale} should answer 200`).toBe(200);

    // A visible heading with words in it. A blank page, a shell that never
    // rendered and an error boundary all fail here - which is the point: an
    // assertion that a page "loaded" would pass on every one of them.
    const heading = page.locator('h1').first();
    await expect(heading).toBeVisible();
    await expect(heading).toHaveText(/\S/);

    // Critical and serious, on purpose. This started as critical-only, and the
    // first real run showed why that was too low a bar: axe reported a serious
    // `label-content-name-mismatch` on both locales and the job stayed green,
    // so the finding was visible only to whoever read the log. A violation a
    // voice-control user hits directly is not a note.
    const results = await new AxeBuilder({ page }).analyze();
    const byImpact = (impact: string) => results.violations.filter((v) => v.impact === impact);

    const describe = (violations: typeof results.violations): string[] =>
      violations.flatMap((v) =>
        v.nodes.map((node) => `${v.id} [${v.impact}] ${node.target.join(' ')} - ${v.help}`)
      );

    const blocking = [...byImpact('critical'), ...byImpact('serious')];
    expect(describe(blocking), `critical or serious accessibility violations on /${locale}`).toEqual(
      []
    );
  });
}
