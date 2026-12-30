// tests/e2e/measurements.test.ts
//
// The measurements the treatment rows claimed but could not run, on the routes
// they belong to, at 390x844 (a phone), in both locales. Each case names the row
// it measures so a failure says which claim broke.
//
// What this file is not: it is not a replacement for the source-level tests those
// rows already have. Those pin the declaration; these pin what a browser actually
// does with it. Where a measurement cannot be made in a headless browser, the row
// is listed as not automated in the report rather than asserted weakly here.
import { readFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { AxeBuilder } from '@axe-core/playwright';
import { SUPPORTED_LOCALES } from '../../src/lib/i18n/locales';
import { stubPiSdk } from './fixtures/pi-sdk';

const PHONE = { width: 390, height: 844 };

/**
 * The e2e job runs two legs: the closed catalogue (the product default) and the
 * open one. The middleware gates every hotel detail URL behind this flag, so the
 * measurements that need a detail page only exist in the open leg, and the gate
 * itself is only observable in the closed one. Neither leg skips a measurement to
 * go green: each runs the cases its own state can answer.
 */
const catalogueOpen = process.env.CATALOG_OPEN === 'true';

/** The ids and the session the global setup seeded, written by tests/e2e/global-setup.ts. */
type Seed = { hotelId: string; sessionCookie: string };
const seed = (): Seed => JSON.parse(readFileSync('/tmp/va-e2e-seed.json', 'utf8')) as Seed;

/**
 * Sign the browser in with the session the global setup minted, the same way the
 * app issues one. Protected pages are part of the treatment's claims and none of
 * them can be measured signed out.
 */
async function signIn(page: Page): Promise<void> {
  const { sessionCookie } = seed();
  // The app names its cookie from NODE_ENV (src/lib/auth/options.ts): a
  // production build, which is what `next start` serves in CI, reads
  // __Secure-next-auth.session-token and nothing else. A cookie under the
  // development name is not a session there at all - run 52851787481 sent every
  // protected page to /en/auth/signin?callbackUrl=... for that reason. Chromium
  // accepts a Secure cookie on http://localhost, so the production name works
  // against the local server.
  // Both names, because the build's mode is not something the test process can
  // know: `next start` serves a production build (NODE_ENV=production, so the app
  // reads __Secure-next-auth.session-token) while the test runner's own
  // NODE_ENV is whatever npm gave it. Inferring from the runner set the
  // development name and the app saw no session at all (run 52856153391).
  // next-auth reads its configured name and ignores the other.
  await page.context().addCookies([
    {
      name: '__Secure-next-auth.session-token',
      value: sessionCookie,
      domain: 'localhost',
      path: '/',
      httpOnly: true,
      sameSite: 'None',
      secure: true,
    },
    {
      name: 'next-auth.session-token',
      value: sessionCookie,
      domain: 'localhost',
      path: '/',
      httpOnly: true,
      sameSite: 'Lax',
    },
  ]);
  // Ask the app what it sees. A session the app refuses should say so here,
  // where the reason is obvious, instead of surfacing as a redirect on whichever
  // protected page a measurement happens to open first.
  const answer = await page.request.get('/api/auth/session');
  const body = (await answer.json()) as { user?: { id?: string } };
  expect(
    body.user?.id,
    `the app did not accept the minted session (both cookie names set): /api/auth/session answered ${JSON.stringify(body)}`
  ).toBeTruthy();
}

/** Routes that render without a session. Used for the header-clearance sweep. */
const PUBLIC_ROUTES = [
  '',
  '/hotels',
  '/cities',
  '/about',
  '/contact',
  '/blog',
  '/careers',
  '/help',
  '/ai',
  '/search',
] as const;

/**
 * Read the computed font of the first match, looked up at read time.
 *
 * Not through a locator handle: after hydration React replaces the node the
 * server rendered, and getComputedStyle on a node that is no longer in the
 * document returns the empty string for every property. Number('') is 0, so a
 * stale node makes a weight assertion read 0 and PASS while proving nothing.
 * FE-27 flipped on exactly that in run 52851787481: the weight case passed and
 * the font-family case, which cannot be vacuous, failed with "".
 */
async function computedFont(page: Page, selector: string) {
  await page.waitForFunction(
    (sel) => {
      const element = document.querySelector(sel);
      return Boolean(element && element.isConnected) && document.fonts.status === 'loaded';
    },
    selector
  );
  return page.evaluate((sel) => {
    const element = document.querySelector(sel);
    if (!element) {throw new Error(`no ${sel} on the page`);}
    const computed = window.getComputedStyle(element);
    return { weight: computed.fontWeight, family: computed.fontFamily, connected: element.isConnected };
  }, selector);
}

/**
 * Axe answers "no violations" for a page that rendered nothing, so an empty page
 * is a vacuous pass: the scan is green because there was nothing to scan.
 *
 * The precondition is the page's own content, not a number of elements. A count
 * is a magic number in both directions - the first one here (150) failed a real
 * 115-element page, and any count would pass a large page that rendered the
 * wrong thing. So: the page must show its own heading, with text, and if the case
 * knows a string that only that page carries, that string must be in the page.
 */
async function assertDrawn(page: Page, where: string, expected?: string) {
  // The page's own heading when it has one. Some states have no h1 - the wallet
  // before Pi answers, for instance - so the main region and its text stand in
  // for it rather than the case skipping the page.
  const heading = page.locator('h1').first();
  if ((await heading.count()) > 0) {
    await expect(heading, `${where} drew a heading that is not visible`).toBeVisible();
    const text = (await heading.innerText()).trim();
    expect(text.length, `${where} drew an empty heading`).toBeGreaterThan(0);
  } else {
    const main = page.locator('main').first();
    await expect(main, `${where} drew neither a heading nor a main region`).toBeVisible();
    const text = (await main.innerText()).trim();
    expect(text.length, `${where} drew an empty main region`).toBeGreaterThan(0);
  }
  if (expected) {
    await expect(page.locator('body'), `${where} does not show "${expected}"`).toContainText(expected);
  }
}

function assertAxeRan(passes: number, where: string) {
  expect(passes, `axe reported no passing rule on ${where}: the scan measured nothing`).toBeGreaterThan(0);
}

async function open(page: Page, path: string, theme?: 'light' | 'dark') {
  await stubPiSdk(page);
  if (theme) {
    // The theme is a `data-theme` attribute written from localStorage by
    // next-themes with enableSystem=false, so emulateMedia alone would not move
    // it. Setting the stored key before the first paint is what a visitor who
    // chose light mode has.
    await page.addInitScript((value) => {
      window.localStorage.setItem('va-travel-theme', value);
    }, theme);
  }
  const response = await page.goto(path);
  expect(response?.status(), `GET ${path} should answer 200`).toBe(200);
}

test.describe('at 390x844', () => {
  test.use({ viewport: PHONE });

  for (const locale of SUPPORTED_LOCALES) {
    test(`FE-10: the header controls are at least 44x44 (${locale})`, async ({ page }) => {
      await open(page, `/${locale}`);

      // The controls FE-10 grew. Each must be a fingertip in the rendered page,
      // not only in the stylesheet.
      const selectors = ['.notif-btn', '.hdr .pill'];
      for (const selector of selectors) {
        const box = await page.locator(selector).first().boundingBox();
        expect(box, `${selector} should be rendered on /${locale}`).not.toBeNull();
        expect(box!.width, `${selector} width on /${locale}`).toBeGreaterThanOrEqual(44);
        expect(box!.height, `${selector} height on /${locale}`).toBeGreaterThanOrEqual(44);
      }

      // The theme switch is deliberately drawn at 40px wide with a 44x44 hit
      // area around it, so its box is not the measurement - what a finger hits
      // is. Two points 2px outside the drawn box must still land on it.
      const toggle = page.locator('.tgl').first();
      const drawn = await toggle.boundingBox();
      expect(drawn, `the theme switch should be rendered on /${locale}`).not.toBeNull();
      const hits = await page.evaluate((box) => {
        // The box is geometry, so it can outlive the node it was measured on. If
        // the switch is gone, say so instead of hit-testing a rectangle.
        const toggleEl = document.querySelector('.tgl');
        if (!toggleEl || !toggleEl.isConnected) {return null;}
        const at = (x: number, y: number) => {
          const element = document.elementFromPoint(x, y);
          return Boolean(element && element.closest('.tgl'));
        };
        const midY = box.y + box.height / 2;
        // One pixel outside the drawn box, which is well inside the 44px area
        // around it. Two pixels lands exactly on that area's own edge, and a
        // point on a boundary is not a reliable hit test.
        return [at(box.x - 1, midY), at(box.x + box.width + 1, midY)];
      }, drawn!);
      expect(hits, `the theme switch is no longer in the document on /${locale}`).not.toBeNull();
      expect(hits, `the theme switch hit area on /${locale} is only ${drawn!.width}px wide`).toEqual([
        true,
        true,
      ]);
    });

    test(`FE-19: the first heading clears the fixed header on every public route (${locale})`, async ({
      page,
    }) => {
      const failures: string[] = [];
      for (const route of PUBLIC_ROUTES) {
        await open(page, `/${locale}${route}`);
        const header = page.locator('header.hdr').first();
        await expect(header).toBeVisible();
        const headerBox = await header.boundingBox();
        const heading = page.locator('h1').first();
        const count = await heading.count();
        if (count === 0) {
          failures.push(`${route || '/'}: no h1 to measure`);
          continue;
        }
        const headingBox = await heading.boundingBox();
        if (!headerBox || !headingBox) {
          failures.push(`${route || '/'}: no box for header or h1`);
          continue;
        }
        // The heading must start at or below the header's bottom edge. A page
        // that renders its h1 under the fixed bar hides the first line of text
        // behind it, which is what FE-19 was about.
        if (headingBox.y + 1 < headerBox.y + headerBox.height) {
          failures.push(
            `${route || '/'}: h1 top ${Math.round(headingBox.y)} is above header bottom ${Math.round(
              headerBox.y + headerBox.height
            )}`
          );
        }
      }
      expect(failures).toEqual([]);
    });

    test(`FE-30: the home date fields show where focus is (${locale})`, async ({ page }) => {
      await open(page, `/${locale}`);
      const date = page.locator('input[type="date"]').first();
      await expect(date).toHaveCount(1);
      await date.focus();
      // The focus has to be on the field before the ring is read. `:focus-within`
      // only matches while it is, and after hydration React can replace the input
      // it rendered: the old node keeps the focus call, the new one is not
      // focused, and the wrapper has no ring to read. That is what made this case
      // fail once and pass on retry (run 52861037007), and it is the same detached
      // node that made FE-27 flip.
      await expect(date, `the date field on /${locale} did not take focus`).toBeFocused();
      // The input is transparent and has `outline: none` on purpose: the visible
      // field is the wrapper, and the ring is drawn by `.sfield:focus-within`.
      // Measuring the input measured an element that is designed to be invisible.
      // Re-resolved inside the page rather than read from the handle that took the
      // focus: after hydration that handle can point at a node that is no longer
      // in the document, and its computed style is empty.
      const ring = await page.evaluate(() => {
        const element = document.querySelector('input[type="date"]');
        if (!element || !element.isConnected) {return null;}
        const field = element.closest('.sfield') ?? element.parentElement;
        if (!field) {return null;}
        const style = window.getComputedStyle(field);
        return {
          className: field.className,
          outlineStyle: style.outlineStyle,
          outlineWidth: style.outlineWidth,
          borderColor: style.borderColor,
        };
      });
      expect(ring, `the date field on /${locale} has no wrapper to draw a ring on`).not.toBeNull();
      // The ring is read through a poll, so a style recalc that lands a frame
      // after the focus is not read as "no ring".
      await expect
        .poll(
          async () =>
            page.evaluate(() => {
              const field = document.querySelector('.sfield');
              if (!field) {return null;}
              return window.getComputedStyle(field).outlineStyle;
            }),
          { message: `no focus ring on the date field wrapper of /${locale}` }
        )
        .not.toBe('none');
    });
  }

  test('FE-27: Arabic headings ask for a weight Cairo ships, and Cairo is the font', async ({
    page,
  }) => {
    await open(page, '/ar');
    const style = await computedFont(page, 'h1');
    // An empty or detached read proves nothing, so it fails here rather than
    // reading as a weight of 0 and passing.
    expect(style.connected, 'the h1 the measurement read is no longer in the document').toBe(true);
    expect(style.family, 'the h1 on /ar has no computed font-family').not.toBe('');
    expect(style.weight, `h1 weight on /ar is "${style.weight}"`).toMatch(/^\d+$/);
    // Cairo ships 300 to 600. 700 and above is synthesised: uneven joins.
    expect(Number(style.weight), `h1 weight on /ar is ${style.weight}`).toBeLessThanOrEqual(600);
    expect(style.family.toLowerCase()).toContain('cairo');
  });

  test('FE-21: the Arabic page is right-to-left and its arrows are mirrored', async ({ page }) => {
    test.skip(!catalogueOpen, 'needs an open catalogue: the detail page 404s when it is closed');
    // The arrows live on the pages that draw a breadcrumb or a plan chevron, so
    // the measurement runs on a hotel detail page, which draws one.
    const { hotelId } = seed();

    await open(page, `/ar/hotels/${hotelId}`);
    const direction = await page.evaluate(
      () => window.getComputedStyle(document.documentElement).direction
    );
    expect(direction).toBe('rtl');

    // The breadcrumb that carries the arrow is drawn from the hotel's own data,
    // so it appears after the page has fetched it. Reading the DOM straight after
    // goto measured a page with no arrow in it and reported that as "the page
    // draws no arrow" (run 52851787481); wait for the arrow to exist before
    // deciding anything about it.
    await expect(
      page.locator('.vg-arrow').first(),
      'the hotel detail page drew no breadcrumb arrow'
    ).toBeVisible({ timeout: 15_000 });

    const mirrored = await page.evaluate(() => {
      const arrows = Array.from(document.querySelectorAll('.vg-arrow'));
      return arrows.map((arrow) => window.getComputedStyle(arrow).transform);
    });
    // A page with no arrow proves nothing about mirroring, so this fails rather
    // than passing on an empty list.
    expect(mirrored.length, 'no .vg-arrow on /ar/hotels to measure').toBeGreaterThan(0);
    for (const transform of mirrored) {
      expect(transform, 'a .vg-arrow on /ar should be flipped').toContain('-1');
    }

    await open(page, `/en/hotels/${hotelId}`);
    const englishDirection = await page.evaluate(
      () => window.getComputedStyle(document.documentElement).direction
    );
    expect(englishDirection).toBe('ltr');
    // Same wait as the Arabic half: the breadcrumb is drawn from the hotel's own
    // data, so reading straight after goto measures a page without it and
    // reports "no arrow to compare against" (run 52857420618).
    await expect(
      page.locator('.vg-arrow').first(),
      'the English hotel detail page drew no breadcrumb arrow'
    ).toBeVisible({ timeout: 15_000 });
    const englishArrows = await page.evaluate(() =>
      Array.from(document.querySelectorAll('.vg-arrow')).map(
        (arrow) => window.getComputedStyle(arrow).transform
      )
    );
    expect(englishArrows.length, 'no .vg-arrow on /en/hotels to compare against').toBeGreaterThan(0);
    for (const transform of englishArrows) {
      expect(transform, 'a .vg-arrow on /en should not be flipped').not.toContain('-1');
    }
  });

  test('FE-31: the language switcher names languages, not countries', async ({ page }) => {
    await open(page, '/en');
    const trigger = page.locator('.hdr .pill').first();
    await trigger.click();
    const options = page.locator('#lang-panel button');
    await expect(options).toHaveCount(2);
    const labels = (await options.allInnerTexts()).map((text) => text.trim());
    expect(labels.sort()).toEqual(['English', 'العربية'].sort());
    // A country name here was the defect: a Saudi flag for Arabic and a British
    // one for English labelled a language with a country.
    for (const label of labels) {
      expect(label).not.toMatch(/Saudi|British|UK|KSA|United Kingdom/i);
    }
  });

  test('FE-11: the header is reachable by keyboard, in order, and every control is named', async ({
    page,
  }) => {
    await open(page, '/en');
    const reached: string[] = [];
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press('Tab');
      const info = await page.evaluate(() => {
        const element = document.activeElement as HTMLElement | null;
        if (!element || element === document.body) {return null;}
        // The accessible name, in the order the platform computes it:
        // aria-labelledby, then aria-label, then an associated <label> (a form
        // control inside a <label> is named by that label's text), then the
        // element's own text. A placeholder is deliberately not a name.
        const labelledBy = element.getAttribute('aria-labelledby');
        const fromLabelledBy = labelledBy
          ? labelledBy
              .split(/\s+/)
              .map((id) => document.getElementById(id)?.textContent ?? '')
              .join(' ')
          : '';
        const labels = (element as HTMLInputElement).labels;
        const fromLabels = labels ? Array.from(labels).map((l) => l.textContent ?? '').join(' ') : '';
        const name = (
          fromLabelledBy ||
          element.getAttribute('aria-label') ||
          fromLabels ||
          element.innerText ||
          ''
        )
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 60);
        return {
          tag: element.tagName.toLowerCase(),
          className: element.className,
          name,
          html: element.outerHTML.slice(0, 300),
        };
      });
      if (info) {
        reached.push(
          `${info.tag}.${String(info.className).split(' ')[0]}|${info.name}|${info.html}`
        );
      }
    }
    expect(reached.length, 'nothing in the header is focusable').toBeGreaterThan(3);
    // Every stop must carry a name a screen reader can announce: an unnamed
    // control is the defect FE-11 was about.
    for (const stop of reached) {
      const name = stop.split('|')[1] ?? '';
      expect(name.trim().length, `unnamed focus stop: ${stop}`).toBeGreaterThan(0);
    }
    // The bell and the theme switch are in the header and must be reachable.
    const joined = reached.join(' ');
    expect(joined).toContain('notif-btn');
    expect(joined).toContain('tgl');
  });
});

test.describe('the closed catalogue gate', () => {
  test('a hotel detail URL answers 404 and the hotels API answers an empty list', async ({
    page,
    request,
  }) => {
    test.skip(catalogueOpen, 'this is the closed-catalogue leg');
    const { hotelId } = seed();

    const detail = await page.goto(`/en/hotels/${hotelId}`);
    expect(detail?.status(), 'a closed catalogue must not serve a hotel detail page').toBe(404);

    const list = await request.get('/api/hotels');
    expect(list.status(), '/api/hotels should still answer').toBe(200);
    const body = (await list.json()) as { hotels: unknown[] };
    expect(body.hotels, 'a closed catalogue must not list hotels').toEqual([]);
  });
});

test.describe('theme and accessibility', () => {
  test.use({ viewport: PHONE });

  for (const theme of ['dark', 'light'] as const) {
    test(`FE-9: axe finds no critical or serious violation in ${theme} mode`, async ({ page }) => {
      await open(page, '/en', theme);
      const applied = await page.evaluate(() =>
        document.documentElement.getAttribute('data-theme')
      );
      expect(applied, 'the stored theme should be applied before the page renders').toBe(theme);

      // The home page's own heading, so a blank page or an error page cannot be
      // scanned as if it were the home page.
      await assertDrawn(page, `/en in ${theme} mode`, 'Where to');
      const results = await new AxeBuilder({ page }).analyze();
      assertAxeRan(results.passes.length, `/en in ${theme} mode`);
      const blocking = results.violations
        .filter((v) => v.impact === 'critical' || v.impact === 'serious')
        .flatMap((v) =>
        v.nodes.map(
          (node) =>
            `${v.id} [${v.impact}] ${node.target.join(' ')} :: ${node.html.slice(0, 160)}`
        )
      );
      expect(blocking, `critical or serious violations on /en in ${theme} mode`).toEqual([]);
    });
  }

  test('FE-9: the protected pages have no critical or serious violation either', async ({ page }) => {
    // Five pages, five axe runs: the default 30s is not enough for that.
    test.setTimeout(120_000);
    // The prescription names these five. They are behind the session, which is
    // why the home page was the only page measured until now.
    await signIn(page);
    const routes = ['/en/bookings', '/en/wallet', '/en/dashboard', '/en/settings', '/ar/bookings'];
    const failures: string[] = [];
    for (const route of routes) {
      // The Pi SDK is stubbed for every other measurement; without it the wallet
      // renders its "Connecting…" branch instead of the page, and the scan (and
      // the heading check) measure the wrong state. It has no h1 in that branch,
      // which is how this was found (run 52860011045).
      await stubPiSdk(page);
      const response = await page.goto(route);
      expect(response?.status(), `GET ${route} should answer 200 when signed in`).toBe(200);
      // Signed out, these redirect to sign-in and the measurement would be of the
      // wrong page. Assert the page is the one asked for.
      expect(page.url(), `${route} redirected to ${page.url()}`).toContain(route);
      await assertDrawn(page, route);
      const results = await new AxeBuilder({ page }).analyze();
      assertAxeRan(results.passes.length, route);
      for (const violation of results.violations) {
        if (violation.impact !== 'critical' && violation.impact !== 'serious') {continue;}
        for (const node of violation.nodes) {
          failures.push(`${route}: ${violation.id} [${violation.impact}] ${node.target.join(' ')}`);
        }
      }
    }
    expect(failures, 'critical or serious violations on the protected pages').toEqual([]);
  });

  test('FE-12: an Arabic hotel detail page has no critical or serious violation', async ({
    page,
  }) => {
    test.skip(!catalogueOpen, 'needs an open catalogue: the detail page 404s when it is closed');
    // The row is about the detail page. The list page renders no hotel link with
    // this seed, so the id comes from the seed itself.
    const id = seed().hotelId;
    await open(page, `/ar/hotels/${id}`);
    await assertDrawn(page, `/ar/hotels/${id}`);
    const results = await new AxeBuilder({ page }).analyze();
    assertAxeRan(results.passes.length, `/ar/hotels/${id}`);
    const blocking = results.violations
      .filter((v) => v.impact === 'critical' || v.impact === 'serious')
      .flatMap((v) =>
        v.nodes.map(
          (node) =>
            `${v.id} [${v.impact}] ${node.target.join(' ')} :: ${node.html.slice(0, 160)}`
        )
      );
    expect(blocking, `critical or serious violations on /ar/hotels/${id}`).toEqual([]);
  });
});

test.describe('the crawler-facing files and the SDK', () => {
  test('PI-1: robots.txt and sitemap.xml revalidate instead of sitting in the CDN', async ({
    request,
  }) => {
    for (const path of ['/robots.txt', '/sitemap.xml']) {
      const response = await request.get(path);
      expect(response.status(), `${path} should answer 200`).toBe(200);
      const cacheControl = (response.headers()['cache-control'] ?? '').toLowerCase();
      expect(cacheControl, `${path} Cache-Control`).toContain('must-revalidate');
      expect(cacheControl, `${path} must not be cached at the edge`).not.toMatch(/s-maxage=[1-9]/);
    }
  });

  test('PI-10: the Pi SDK loads from the head, before any interaction', async ({ page }) => {
    await open(page, '/en/auth/signin');
    const inHead = await page.evaluate(() => {
      const scripts = Array.from(document.head.querySelectorAll('script[src]')) as HTMLScriptElement[];
      return scripts.some((script) => script.src.includes('sdk.minepi.com/pi-sdk.js'));
    });
    expect(inHead, 'the Pi SDK script should be in <head>, not injected on interaction').toBe(true);
  });

  test('FE-16: a slow SDK shows a connecting state, not "Pi Browser required"', async ({ page }) => {
    // The wallet is where the fix is (7d1c095): while the SDK is still
    // initialising it shows the connecting card, and the "Pi Browser Required"
    // card only once the SDK has actually answered unavailable.
    await signIn(page);
    await stubPiSdk(page, { delayMs: 3000 });
    // `commit` returns as soon as the response starts: with the default `load`,
    // the browser waits for the delayed SDK and the connecting state is already
    // gone by the time the test looks.
    await page.goto('/en/wallet', { waitUntil: 'commit' });

    const connecting = page.getByText('Connecting…').first();
    const required = page.getByText('Pi Browser Required').first();
    await expect(connecting).toBeVisible({ timeout: 2500 });
    await expect(required).toHaveCount(0);
  });

  test('FE-16: the required copy appears once the SDK really is unavailable', async ({ page }) => {
    // The other half of the claim: the connecting state must not be permanent.
    // The SDK request fails outright, which is what a browser without Pi looks
    // like from the page's side.
    await signIn(page);
    await page.route('**/sdk.minepi.com/pi-sdk.js', (route) => route.abort());
    await page.goto('/en/wallet');
    // 25 seconds, not 10: the provider's give-up window is FALLBACK_WINDOW_MS =
    // 25_000 (pi-provider.tsx:447), and until it expires the page is meant to say
    // "Connecting…" rather than blame the browser. So the copy does appear - the
    // row's "immediately" was the wrong assumption, not the page. Whether a
    // quarter of a minute is the right length is a product decision, not this
    // measurement's; what this pins is that the state machine terminates.
    await expect(page.getByText('Pi Browser Required').first()).toBeVisible({ timeout: 30_000 });
  });
});
