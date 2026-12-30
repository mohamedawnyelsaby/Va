// tests/e2e/auth-reload.test.ts
//
// AUTH-2 (C2): what a reload costs, with the session accepted and with it
// refused, and what the recovery path looks like. No auth behaviour is changed
// here - this only measures and photographs it.
//
// The two states a reload can find:
//   accepted - the cookie the app minted, so /en/dashboard renders;
//   refused  - a cookie the app cannot decode, so the page answers a redirect to
//              /auth/signin?callbackUrl=... and the visitor is asked to sign in
//              again rather than shown an empty page.
//
// Screenshots of both land in the test's output directory, which the e2e job
// uploads as an artifact.
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { stubPiSdk } from './fixtures/pi-sdk';

type Seed = { sessionCookie: string };
const seed = (): Seed => JSON.parse(readFileSync('/tmp/va-e2e-seed.json', 'utf8')) as Seed;

/**
 * Both cookie names, because the build's mode is not visible to the test process:
 * `next start` serves a production build, which reads the __Secure- name, while
 * the runner's own NODE_ENV is whatever npm gave it. next-auth reads its
 * configured name and ignores the other.
 */
async function setSession(page: Page, value: string): Promise<void> {
  await page.context().addCookies([
    {
      name: '__Secure-next-auth.session-token',
      value,
      domain: 'localhost',
      path: '/',
      httpOnly: true,
      sameSite: 'None',
      secure: true,
    },
    {
      name: 'next-auth.session-token',
      value,
      domain: 'localhost',
      path: '/',
      httpOnly: true,
      sameSite: 'Lax',
    },
  ]);
}

/** How long a reload of one route takes, in milliseconds, and where it landed. */
async function reloadCost(page: Page, path: string) {
  const started = Date.now();
  const response = await page.goto(path, { waitUntil: 'load' });
  const elapsed = Date.now() - started;
  // A redirect to sign-in is a second request; count the hops so the number is
  // not read as one document load when it was two.
  let hops = 0;
  for (let request = response?.request().redirectedFrom(); request; request = request.redirectedFrom()) {
    hops += 1;
  }
  return { elapsed, status: response?.status() ?? 0, hops, url: page.url() };
}

test.describe('AUTH-2: the cost of a reload', () => {
  test('accepted: the dashboard renders, and the reload cost is measured', async ({ page }, testInfo) => {
    await stubPiSdk(page);
    await setSession(page, seed().sessionCookie);

    const cost = await reloadCost(page, '/en/dashboard');
    await expect(page, `the dashboard did not render: landed on ${cost.url}`).toHaveURL(/\/en\/dashboard/);
    await expect(page.locator('h1').first()).toBeVisible();

    await page.screenshot({ path: testInfo.outputPath('auth-reload-accepted.png'), fullPage: false });
    console.log(`AUTH-2 accepted reload: ${cost.elapsed}ms, ${cost.hops} redirect(s), status ${cost.status}`);
  });

  test('refused: the visitor is sent to sign in with the page they wanted, and can come back', async ({
    page,
  }, testInfo) => {
    await stubPiSdk(page);
    // A cookie with the right name and a value the app cannot decode: the same
    // state as an expired or rotated secret, which is the realistic refusal.
    await setSession(page, 'not-a-token');

    const cost = await reloadCost(page, '/en/dashboard');
    expect(cost.url, 'a refused session rendered the dashboard').toContain('/auth/signin');
    expect(cost.url, 'the sign-in redirect dropped the page the visitor asked for').toContain(
      'callbackUrl=%2Fen%2Fdashboard'
    );

    await page.screenshot({ path: testInfo.outputPath('auth-reload-refused.png'), fullPage: false });
    console.log(`AUTH-2 refused reload: ${cost.elapsed}ms, ${cost.hops} redirect(s), status ${cost.status}`);

    // The recovery path: the session is valid again, and the visitor gets the
    // page they were trying to reach without retyping the URL.
    await setSession(page, seed().sessionCookie);
    const back = await reloadCost(page, '/en/dashboard');
    await expect(page, `recovery did not land on the dashboard: ${back.url}`).toHaveURL(/\/en\/dashboard/);
    await page.screenshot({ path: testInfo.outputPath('auth-reload-recovered.png'), fullPage: false });
    console.log(`AUTH-2 recovered reload: ${back.elapsed}ms, ${back.hops} redirect(s), status ${back.status}`);
  });
});
