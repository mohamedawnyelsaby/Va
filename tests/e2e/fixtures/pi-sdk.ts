// tests/e2e/fixtures/pi-sdk.ts
//
// Pi's SDK is a script from their CDN. The harness never loads it: this routes
// that request to a local stub, so no page under test talks to Pi at all and no
// real payment can ever be created from a test.
import type { Page, Route } from '@playwright/test';

const STUB = `
  window.Pi = {
    init: function () {},
    authenticate: async function () {
      return { user: { uid: 'e2e-uid', username: 'e2e' }, accessToken: 'e2e' };
    },
    createPayment: async function () {
      return { identifier: 'e2e-payment' };
    },
    getPaymentStatus: function () {
      return new Promise(function () {});
    },
  };
`;

export async function stubPiSdk(page: Page, opts: { delayMs?: number } = {}): Promise<void> {
  await page.route('**/sdk.minepi.com/pi-sdk.js', async (route: Route) => {
    if (opts.delayMs) {await new Promise((resolve) => setTimeout(resolve, opts.delayMs));}
    await route.fulfill({ status: 200, contentType: 'application/javascript', body: STUB });
  });
}
