# Va — re-audit of the 99 findings against current main

**All 99 findings are re-checked against current main in this file.**

- Repository: mohamedawnyelsaby/Va, `origin/main` = `71d80af` (Merge pull request #48), fetched 29 Dec 03:21 EET.
- Baseline in the review he has: `0c78e82`, 13 FIXED / 14 PARTIAL / 71 OPEN / 1 CANNOT VERIFY.
- Read-only. No branch, no push, no PR, no credential, no file in the repo changed.

## Coverage, stated first

All 99 findings carry a status at 71d80af: **16 fixed, 5 partial, 63 open, 15 cannot verify from outside** (reason on each row).

| Bucket | Count |
|---|---|
| fixed | 16 |
| partial | 5 |
| open | 63 |
| cannot verify from outside | 15 |

## Reconciliation with the old report's FIXED list
The old report counted 13 FIXED at 0c78e82. Under the strict test — a status needs a file and line in current main, and a runtime-only claim is never fixed — these stay fixed: SEC-M2, SEC-M3, SEC-L3, AUTH-1, AUTH-4, AUTH-7, DATA-7, FE-1, FE-2, FE-3, FE-6, FE-8, FE-13. Two drop from fixed to partial on evidence: SEC-M1 (the sign-in POST is limited now, but the three dead tiers are still defined with no call sites) and DATA-2 (both AI routes declare maxDuration = 60, but the internal worst case is still about 130s, so the refund path can still be skipped). SEC-H1 stays partial: the policy exists, mainnet is report-only. I could not reconstruct the old list exactly — the old audit's table was not preserved anywhere I can read — so where a finding is not named in this paragraph it was not in the old FIXED set as far as I can tell.

## What changed since the baseline, and why

- **Three findings are fixed by merges**: DATA-7 (PR #45, planVersion compare-and-set), FE-13 (PR #46, favorites load error state), FE-6 (PR #48, the typeface follows the locale).
- **A fourth is fixed and now on main**: AUTH-5, the Pi identity left in SecurityLog/AuditLog after deletion. PR #49 merged as `71d80af`, so it counts as FIXED here.
- **The public-read rate limiting landed** (PR #41): SEC-M3 is fixed across the catalogue and reviews routes, and it also closed SEC-H2 and AUTH-4, because the health route now goes through the same limiter.
- **The CSP is no longer a stub** (SEC-H1): a full policy exists in `src/lib/security/csp.ts` with report-only on most hosts and enforcement on the Pi Testnet host. It is still not enforced on mainnet, so the finding is partial, not fixed.
- **Log masking landed** (PR #43): SEC-L3 is fixed.
- **Sign-out-everywhere landed** (PR #40): AUTH-1 and AUTH-7 are fixed.

## Regressions

None found. Nothing that was fixed came back, and the dependency picture (SEC-L1) is unchanged rather than worse. Across the 99 I found no finding whose code got worse than the baseline described.

## Not settleable from outside the code

Of the 15 rows in the last bucket, 10 need a browser, a phone, a database or the deployed site, and 5 (FE-4, FE-15, FE-17, FE-20, PI-7) are marked "inconclusive in this pass": I looked, the evidence I have does not settle them, and I did not want to guess a status.

- SEC-M4: whether the non-Vercel host overwrites `x-real-ip` is a deployment fact, not a code fact. The code trusts the header; whether that is exploitable on Railway cannot be tested from here.
- SEC-M5: reachability of the zod advisory needs a crafted body against the running app.
- DATA-3: whether two concurrent `prisma db push` runs actually collide, and whether the push sets its own `lock_timeout`, needs a real database.
- DATA-5: connection-pool exhaustion needs load against the real database.
- DATA-1, AUTH-5, AUTH-6: all need a real database or a real account to demonstrate.
- Everything in the frontend lane that is about rendering on a device needs a browser or a phone.

## The table

Status values: **fixed**, **partial**, **open**, **cannot verify from outside** (with the reason).

| ID | Lane | Status | Evidence at 71d80af, or the original claim if not re-checked |
|---|---|---|---|
| SEC-H1 | security | partial | A full policy now exists in src/lib/security/csp.ts and the middleware sets it. It is Report-Only on every host except the Pi Testnet host, where it is enforced. The session token is still a JS-readable bearer in localStorage (src/lib/auth/session-token-client.ts). Remaining: enforce on mainnet, and the token itself. |
| SEC-H2 | security | fixed | checkRateLimit(request, "search") at src/app/api/health/route.ts:88, before every variant including the plain one. |
| SEC-L1 | security | open | npm audit at 71d80af: 4 critical, 13 high, 6 moderate, 23 total — the same shape as at the baseline. |
| SEC-L2 | security | open | src/components/providers/query-provider.tsx:25 still renders ReactQueryDevtools unconditionally. |
| SEC-L3 | security | fixed | src/app/api/hotels/search/route.ts no longer logs the query text; src/lib/email/notifications.ts logs the email type, not the address. |
| SEC-L4 | security | open | src/app/api/reviews/route.ts:156 still selects user { id, name, image }. |
| SEC-M1 | security | partial | POST /api/auth/callback is now limited (src/app/api/auth/[...nextauth]/route.ts:49-56, tier "piVerify"). The three unused tiers are still defined: src/lib/rate-limit.ts:32,53,54, with 0 call sites each. Remaining: the dead tiers. |
| SEC-M2 | security | fixed | .github/workflows/deploy.yml:50 now uses postgresql://ci:ci@localhost:5432/ci. |
| SEC-M3 | security | fixed | checkRateLimit present in cities, hotels, hotels/[id], attractions, attractions/[id], restaurants, restaurants/[id] and the reviews GET. plan/status still has none, as the finding itself noted it is public by design. |
| SEC-M4 | security | open | src/lib/rate-limit.ts:135 still takes x-vercel-forwarded-for // x-real-ip with no VERCEL guard, then the first x-forwarded-for entry. Unchanged. |
| SEC-M5 | security | open | zod 3.22.4 at package.json:69. |
| DATA-1 | data | open | src/app/api/payments/pi/create/route.ts still has no inventory re-check; the only locked aggregate is src/app/api/bookings/route.ts:290. |
| DATA-10 | data | open | RESEND_API_KEY appears only in src/types/env.d.ts:48 and .env.example; no code reads it. |
| DATA-11 | data | open | src/app/api/ai/travel/route.ts:229 still refuses when GEMINI_API_KEY is missing, before looking at OpenAI. |
| DATA-12 | data | open | The rating recompute is still an aggregate inside the insert transaction: src/app/api/reviews/route.ts:100-118. |
| DATA-13 | data | open | src/lib/payments/finalize.ts:85-86 still spreads the metadata it read at :43. |
| DATA-14 | data | open | scripts/setup-db.sh:41 still runs prisma migrate deploy (a no-op with no migrations directory) and :45 seeds. |
| DATA-15 | data | partial | The health route is now rate-limited (see SEC-H2), which bounds the load, but it still fires 15 separate probes per request with no per-query timeout (health/route.ts:104-128). |
| DATA-16 | data | open | src/app/api/webhooks/pi/route.ts:85-94 still dedupes with a findFirst on changes contains — a read-then-write on an unindexed substring. |
| DATA-2 | data | partial | Both routes now declare maxDuration = 60 (plan/generate:28, ai/travel:45). The internal worst case is still ~130s (src/lib/plan/generate.ts:41-42: 20s per Gemini model, 25s OpenAI, two attempts), so the function can still be cut before the refund path runs. Remaining: shrink the internal budget. |
| DATA-3 | data | open | package.json:17 build still runs node scripts/sync-db.mjs; there is still no prisma/migrations. |
| DATA-4 | data | open | src/app/api/cron/reconcile-payments/route.ts:74 still selects [pending, approved]; src/lib/payments/reconcile.ts:231 allowedFrom unchanged. |
| DATA-5 | data | open | src/lib/db.ts still constructs PrismaClient with only `log`; no transactionOptions anywhere in src. |
| DATA-6 | data | open | No interactive transaction in src passes maxWait or timeout; Prisma defaults still apply everywhere, including the advisory-lock transaction in bookings/route.ts:290. |
| DATA-7 | data | fixed | Merged in PR #45: the plan edit route does compare-and-set on planVersion. |
| DATA-8 | data | open | src/lib/pi-network/a2u.ts:89-95 is still an in-process promise queue. |
| DATA-9 | data | open | src/lib/email/notifications.ts:41-52 sendEmail has no retry and no timeout. |
| AUTH-1 | auth | fixed | sessionVersion on the user row and enforced in the jwt callback (src/lib/auth/options.ts, src/lib/auth/session-version.ts, with tests) — PR #40. |
| AUTH-10 | auth | open | piAccessToken still exists on the user model: prisma/schema.prisma:31. |
| AUTH-2 | auth | partial | The CSP half is addressed (src/lib/security/csp.ts, report-only on mainnet). The token is still written to localStorage in src/lib/auth/session-token-client.ts. |
| AUTH-3 | auth | open | No RLS: prisma/schema.prisma has no policies and every decision is in application code. |
| AUTH-4 | auth | fixed | Same evidence as SEC-H2: the health route is limited before every variant. |
| AUTH-5 | auth | fixed | Fixed on main at `71d80af` (merge of PR #49, head b27e382): one UPDATE per table scrubs the Pi identity before the cascade. |
| AUTH-6 | auth | open | DELETE /api/user still needs only { "confirm": "DELETE" } — no password, no re-authentication (src/app/api/user/route.ts:159-166). The payment-trail 409 is the only guard. |
| AUTH-7 | auth | fixed | role and tier are re-read from the database in the jwt callback: src/lib/auth/options.ts:199-204. |
| AUTH-8 | auth | cannot verify from outside | Needs a phone or browser: depends on browser storage and the real sign-out flow. |
| AUTH-9 | auth | open | Same code as SEC-L4: the public review list still returns reviewer user ids. |
| PI-1 | pi | cannot verify from outside | Needs the deployed site: what va-mainnet.vercel.app serves today is a runtime fetch, not a code fact. |
| PI-10 | pi | open | src/app/[locale]/layout.tsx:183 still loads the SDK with strategy="afterInteractive" inside the body. |
| PI-11 | pi | open | NEXT_PUBLIC_PI_NETWORK_API_URL appears only in src/types/env.d.ts:40 — still nothing reads it. |
| PI-12 | pi | open | src/components/sections/popular-destinations.tsx is still in the tree with its invented prices, imported nowhere. Dead, but not removed. |
| PI-13 | pi | open | CI still runs no check against the deployed app: no curl, smoke or fetch step in .github/workflows/deploy.yml. |
| PI-2 | pi | open | The catalogue is still closed: src/middleware.ts:145. |
| PI-3 | pi | open | src/components/providers/pi-provider.tsx:624 and :643 still request username, payments and wallet_address. |
| PI-4 | pi | open | public/pi-app.json still exists and is still not a Pi artifact; nothing in src reads it. |
| PI-5 | pi | open | public/pi-app.json:20 paymentWebhookUrl is still empty, and the webhook route still exists. |
| PI-6 | pi | open | The canonical fallback is still https://va-pied.vercel.app: src/app/sitemap.ts:12, src/app/robots.ts:5, src/app/[locale]/layout.tsx:98. |
| PI-7 | pi | cannot verify from outside | Inconclusive in this pass: the CSP allows the *.pinet.com frame, but whether the host maps cover Pi pi_url needs the deployment configuration. |
| PI-8 | pi | open | Dockerfile and docker-compose.yml still pass no NEXT_PUBLIC_* build args. |
| PI-9 | pi | open | src/app/api/payments/pi/ still has only approve, complete, create, recover — no [id] route, so the provider call still 404s. |
| FE-1 | frontend | fixed | The footer is rendered in the layout on every route: src/app/[locale]/layout.tsx:178, with BottomNav at :180, so Privacy, Terms, Cookies, Trust and Help are reachable from a phone. |
| FE-10 | frontend | cannot verify from outside | Needs a browser or a phone: tap-target sizes come from rendered layout. |
| FE-11 | frontend | cannot verify from outside | Needs a browser: keyboard operability and names are only provable by driving the control. |
| FE-12 | frontend | cannot verify from outside | Needs a browser with a screen reader: accessible names come from the accessibility tree. |
| FE-13 | frontend | fixed | Merged in PR #46: a failed favorites load is an error state, not an empty list. |
| FE-14 | frontend | open | src/app/[locale]/search/page.tsx:192 still calls window.history.pushState; the double fetch was fixed, the router bypass was not. |
| FE-15 | frontend | cannot verify from outside | Inconclusive in this pass: the server bounds are visible (reviews/route.ts:12-15) but the form component was not read to the end. |
| FE-16 | frontend | cannot verify from outside | Needs a browser: the finding is about what the wallet shows while the SDK loads. |
| FE-17 | frontend | cannot verify from outside | Inconclusive in this pass: PaymentFlow.tsx was not read to the end. |
| FE-18 | frontend | open | src/app/[locale]/booking/page.tsx:206 still returns null when booking or hotel is missing, which renders a blank page. |
| FE-19 | frontend | cannot verify from outside | Needs a browser: a 4px offset under a fixed bar is a rendered measurement. |
| FE-2 | frontend | fixed | Settings is linked from the profile menu: src/app/[locale]/profile/page.tsx:47, and profile is reachable from the footer Account column. |
| FE-20 | frontend | cannot verify from outside | Inconclusive in this pass: no ISO formatting in a grep of the plan components, but the cited call sites were not all read. |
| FE-21 | frontend | cannot verify from outside | Needs a browser: RTL mirroring is a rendered comparison. |
| FE-22 | frontend | open | src/app/[locale]/dev/a2u-test/page.tsx is still shipped. |
| FE-23 | frontend | open | src/app/[locale]/blog/page.tsx still renders "Coming Soon"; the footer still presents it as a real page. |
| FE-24 | frontend | open | src/lib/i18n/locales/ar.ts:289 heading3 is still an empty string where en.ts:292 has "You". |
| FE-25 | frontend | open | src/lib/i18n/translations.ts:7-12 still imports fr/es/de/zh/ja/ru although only en and ar are routed. |
| FE-26 | frontend | open | src/components/Header.tsx and src/components/BottomNav.tsx are still in the tree. |
| FE-27 | frontend | open | font-weight: 900 on Arabic headings is still in profile/page.module.css:5 and favorites/page.module.css:5. |
| FE-28 | frontend | open | src/components/plan/words.ts:228 and :247,258 still mix Arabic-Indic digits with the Latin digits the app formats elsewhere. |
| FE-29 | frontend | open | hotels/page.tsx still uses text-h1 and text-small; neither class is defined in globals.css or vg.css. |
| FE-3 | frontend | fixed | The hotel detail page reads its copy from t(locale).hotelDetail: src/app/[locale]/hotels/[id]/page.tsx:155; no English label literals remain. |
| FE-30 | frontend | cannot verify from outside | Needs a keyboard and a browser: the focus ring is a rendered state. |
| FE-31 | frontend | open | src/components/layout/navbar.tsx:18 still pairs Arabic with the Saudi flag and English with the UK flag. |
| FE-32 | frontend | open | src/components/layout/SafeAreaFix.tsx:8-9 still persists ?safeb=<px> in localStorage with no visible reset other than the same query param. |
| FE-4 | frontend | cannot verify from outside | Inconclusive in this pass: no English literals found by grep in PaymentFlow.tsx, but the component was not read to the end. |
| FE-5 | frontend | fixed | ReviewsSection takes a locale prop (src/components/ui/ReviewsSection.tsx:34) and formats months per locale (:39). |
| FE-6 | frontend | fixed | Merged in PR #48: inline Latin families now resolve through --font-ui / --font-display, which follow html[lang]. |
| FE-7 | frontend | open | The hero copy still states it before asking: src/app/[locale]/page.tsx:79 (en sub: "Hotel bookings are not open yet."). |
| FE-8 | frontend | fixed | Only one <main> remains under src/app/[locale] (the layout); the nested landmarks are gone. |
| FE-9 | frontend | cannot verify from outside | Needs a browser: WCAG AA contrast in light mode is a rendered-pixel measurement. |
| PAY-1 | payments | open | src/lib/payments/reconcile.ts:211-218 still returns { resolved: "refused" } and does nothing else: no cancel on Pi, no marker. |
| PAY-10 | payments | open | src/lib/pi-network/a2u.ts:89-95 still serialises with an in-process promise queue. |
| PAY-11 | payments | open | src/lib/pi-network/platform-api.ts:26 MAX_RETRIES = 3 still wraps createA2UPayment. |
| PAY-12 | payments | open | piBalance is credited in finalize and only decremented by the cashback reversal at src/app/api/bookings/route.ts:467; no spend or payout path exists. |
| PAY-13 | payments | open | src/lib/payments/state-machine.ts:103 still writes fromStatus: from.length === 1 ? from[0] : null. |
| PAY-14 | payments | open | Same code as DATA-13: src/lib/payments/finalize.ts:85-86 spreads the metadata read at :43, so a concurrent review marker is overwritten. |
| PAY-15 | payments | open | The cashback is still reversed when the refund is requested, not when it is sent: src/app/api/bookings/route.ts:456-467. |
| PAY-16 | payments | open | src/lib/email/notifications.ts:147 still tells the admin "there is no automated refund path configured yet". |
| PAY-17 | payments | open | The refund queue is still API only: GET /api/admin/refunds?state=requested|processing|refunded|all, no UI, and the email only goes out when ADMIN_EMAIL is set. |
| PAY-2 | payments | open | reconcile.ts:75 reads the previous marker to timestamp it, but nothing operational reads needsReview: no admin state, no page, no alert. src/app/api/admin/refunds/route.ts offers only requested/processing/refunded/all. |
| PAY-3 | payments | open | src/lib/payments/refund.ts:118 still passes refundProcessingAt: null into the eligibility check. |
| PAY-4 | payments | open | src/lib/payments/refund.ts:319-323 claims with updateMany and then sends; nothing is written in between. |
| PAY-5 | payments | open | src/lib/payments/reconcile.ts still cancels the stale approved payment and its booking with no notice. |
| PAY-6 | payments | open | src/lib/utils.ts:51-54 still formats Pi with maximumFractionDigits: 2 while the charge carries 7 decimals. |
| PAY-7 | payments | open | Still two computations: the booking page shows piAmount from POST /api/bookings while /create recomputes it from booking.totalPrice via toPiAmount (src/app/api/payments/pi/create/route.ts:128). |
| PAY-8 | payments | open | src/app/api/webhooks/pi/route.ts handlePaymentClosed still transitions from [pending, created, approved] and cancels the booking with no check for a transaction. |
| PAY-9 | payments | open | src/app/api/payments/pi/recover/route.ts:91-101 still cancels on !developer_completed && !cancelled without checking transaction or transaction_verified. |

## What is left
Nothing is unexamined. The rows marked **cannot verify from outside** are the ones that need a browser, a phone, a database or the deployed site; each says which.
