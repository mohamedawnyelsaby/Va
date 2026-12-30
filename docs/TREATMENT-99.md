# Va: TREATMENT-99

Prescription for every finding still open at `71d80af`, plus the 15 the re-audit could not settle from outside. The executor applies these in order and does not decide anything. Written against the re-audit in `va-99-reaudit-71d80af-final.md` (15 fixed, 5 partial, 64 open, 15 cannot verify) and the six lane reports behind it.

- **84 rows**: 64 open + 5 partial + 15 cannot verify. The 15 fixed findings are not here. One of the 15, FE-4, turned out to be fixed already when its component was read to the end, so its row is the proof rather than a change; it is still counted in the 15 because that is the bucket the re-audit put it in.
- **No row says "investigate".** Where the fix depends on a measurement, the row starts with the command or the query that produces it.
- **Ordering rule**: a row never appears before something it depends on. Batch 0 builds the two things everything else is verified with.
- **Sizes**: 6 to 8 rows per PR, one lane per PR, no payment change inside a frontend PR.

Standing rules that apply to every row below, without repeating them: never push to main; no merge without his written "merge PR #N"; no push and no PR at all until he says "ارفع"; no schema change without showing the SQL and waiting; no environment change; no raised size budget; no weakened or deleted test; no credential without asking him first, naming the vault entry; never a real payment, refund or account deletion; never anything against the deployed database; one branch per batch, named `fix/t99-<batch>`, cut from `71d80af`.

Two rows are schema changes and are marked **[STOP: schema]**. They are AUTH-3 and AUTH-10. For those the executor writes the SQL into the row's own `docs/schema-proposal.md` section, shows it, and waits.

---

# Batch 0: verification capability (PR-0, no findings closed)

Without this, 13 of the 15 unverifiable findings stay unverifiable and the money rows cannot be proved. It ships as its own PR because everything after it is verified by it.

## B0-1: a real Postgres in CI, and a test suite that may only talk to it

- **Where:** `.github/workflows/deploy.yml:14-49` (the single `test` job), `package.json:26` (`"test": "vitest run"`), `vitest.config.ts:8-13`.
- **The change:** three things.
  1. In `deploy.yml`, under `jobs.test`, add a service container: `postgres: image: postgres:16, env: {POSTGRES_USER: ci, POSTGRES_PASSWORD: ci, POSTGRES_DB: ci}, ports: ['5432:5432'], options: >- --health-cmd "pg_isready -U ci" --health-interval 5s --health-timeout 5s --health-retries 10`.
  2. In the same job, after "Install dependencies", add a step `Apply schema to the CI database`: `run: npx prisma db push --skip-generate`, `env: DATABASE_URL: postgresql://ci:ci@localhost:5432/ci`. Then a step `Run database tests`: `run: npm run test:db`.
  3. Add `"test:db": "vitest run --config vitest.db.config.ts"` to `package.json` scripts, and create `vitest.db.config.ts`: `test: { environment: 'node', include: ['tests/db/**/*.test.ts'], globals: true, fileParallelism: false, pool: 'forks', poolOptions: { forks: { singleFork: true } } }`, alias `@` to `./src`, no `setupFiles`.
  4. Create `tests/db/helpers.ts` exporting `assertLocalDatabase()` (throws unless `new URL(process.env.DATABASE_URL).hostname` is `localhost` or `127.0.0.1`), `resetDb()` (one `$executeRawUnsafe` with `TRUNCATE "User","Booking","Payment","PaymentEvent","Hotel","City","Review","Trip","Preference","SecurityLog","AuditLog","Favorite","Attraction","Restaurant" RESTART IDENTITY CASCADE`), and `seedMinimal()` (one user, one hotel with one room type, one city, one booking, using `prisma.create`).
- **The test:** `tests/db/ci-smoke.test.ts`, name `"the CI database is a throwaway local Postgres"`. Asserts `assertLocalDatabase()` does not throw, `prisma.$queryRaw`SELECT current_database()`` returns `ci`, `seedMinimal()` then `resetDb()` leaves `user.count()` at 0. It fails on current main because `test:db`, `vitest.db.config.ts` and `tests/db/` do not exist.
- **Do not touch:** the existing `test` script and `vitest.config.ts` (the unit suite must stay database-free and must keep running in the same job), the build step, and any test under `src/`.
- **Needs:** code and CI only. No credential: the service container is ephemeral and its URL is a literal.
- **Risk:** a `db push` that ever points at a real database would write DDL. The guard is `assertLocalDatabase()` called in `beforeAll` of every `tests/db` file and in `tests/db/helpers.ts` itself; the one check that catches a mistake is that guard throwing.
- **Depends on:** nothing.

## B0-2: the minimum browser harness **[REWRITTEN]**

- **Where:** `package.json:70-88` (devDependencies, no Playwright today), `vitest.config.ts` (jsdom only), `.github/workflows/deploy.yml`.
- **The change:** add dev dependencies `@playwright/test` and `@axe-core/playwright`; create `playwright.config.ts` with `testDir: 'tests/e2e'`, one project (`chromium`, `use: { baseURL: 'http://localhost:3100', locale: 'en-GB', colorScheme: 'light' }`), `webServer: { command: 'npm run start:test', url: 'http://localhost:3100/api/health', reuseExistingServer: false, timeout: 240_000 }`, `globalSetup: './tests/e2e/global-setup.ts'`. Add scripts `"start:test": "next start -p 3100"` and `"test:e2e": "playwright test"`. `tests/e2e/global-setup.ts` calls `assertLocalDatabase()`, `resetDb()`, `seedMinimal()` from `tests/db/helpers.ts` and seeds one confirmed booking. `tests/e2e/fixtures/pi-sdk.ts` exports a `stubPiSdk(page, opts)` that routes `**/sdk.minepi.com/pi-sdk.js` to a fixture script which sets `window.Pi = { init, authenticate: async () => ({ user: { uid: 'e2e-uid', username: 'e2e' }, accessToken: 'e2e' }), createPayment: async () => ({ identifier: 'e2e-payment' }), getPaymentStatus: () => new Promise(() => {}) }`. In `deploy.yml` add a job `e2e` that needs `test`, repeats the Postgres service, runs `npx playwright install --with-deps chromium`, `npx prisma db push`, then `npm run build` and `npm run test:e2e` with the same `DATABASE_URL`, and is a required check: no `continue-on-error`, so the first harness test has to be green before the PR is opened.
- **The test:** `tests/e2e/harness.test.ts`, name `"the home page renders and has no critical accessibility violations"`. Asserts an `h1` is visible at `/en` and `new AxeBuilder({ page }).analyze()` reports no `impact: 'critical'` nodes. It fails on current main because there is no Playwright, no config and no server on 3100.
- **Do not touch:** application code, `next.config.mjs`, the build script, `vitest.config.ts`. This PR adds capability and changes no behaviour.
- **Needs:** browser (CI chromium). Never the deployed site; the harness talks to localhost only.
- **Risk:** the e2e job doubles CI time and a flaky first run blocks the branch. The check that catches it: `--grep @smoke` on a 3-test subset must pass twice in a row locally before the PR is opened.
- **Depends on:** B0-1.

## What Batch 0 converts, finding by finding

| Finding | After Batch 0 | Converted by |
|---|---|---|
| AUTH-8 (old token signs the next person in) | checkable | B0-2: seeded user, a token minted with the CI `NEXTAUTH_SECRET`, cookie dropped, second account signed in |
| FE-4 (PaymentFlow English literals) | checkable | reading the component to the end plus a jsdom render with `next-intl`-free `t()` stub; no browser needed |
| FE-9 (contrast in light mode) | checkable | B0-2 axe `color-contrast` rule on `/en` and `/ar` |
| FE-10 (tap targets under 44px) | checkable | B0-2 `boundingBox()` on each named control at 390x844 |
| FE-11 (mouse-only controls) | checkable | B0-2 keyboard traversal plus axe `aria-*` rules |
| FE-12 (English-only accessible names) | checkable | B0-2 axe `accessible-name` rules on `/ar` |
| FE-15 (review form validation vs server) | checkable | reading `ReviewModal.tsx` to the end plus a jsdom submit against a mocked fetch |
| FE-16 (wallet says "Pi Browser required" while loading) | checkable | B0-2 with a 3s-delayed SDK route stub |
| FE-17 (PaymentFlow diagnostics and raw amount) | checkable | reading `PaymentFlow.tsx` to the end plus a jsdom render with a 7-decimal amount |
| FE-19 (4px under the fixed bar) | checkable | B0-2: header `getBoundingClientRect().bottom` vs first content `top` |
| FE-20 (raw ISO dates in plan screens) | checkable | reading the three plan call sites to the end; a jsdom render of `PlanScreen` with a known trip |
| FE-21 (RTL mirroring) | checkable | B0-2 on `/ar`: computed `direction`, arrow transforms, `textAlign` |
| FE-30 (invisible focus ring on the date fields) | checkable | B0-2: `Tab` to the field, read `outline`/`box-shadow` of the wrapper |
| PI-1 (stale HTML and sitemap on the deployed host) | **not convertible here** | only a post-deploy smoke against the real host can see it; that is PI-13, and it stays the owner's call |
| PI-7 (host to `pi_url` mapping) | **half convertible** | the code half (CSP covers `*.pinet.com`) becomes a unit test in PR-9; the host mapping needs the real `*.pinet.com` deployment |

---

# Batch 1: the payments plan, written before any payment code (PR-1, docs only)

## PLAN-1: `docs/PAYMENTS-PLAN.md`

- **Where:** no file exists. `docs/` holds `003_baseline_instructions.md` and deployment notes.
- **The change:** create `docs/PAYMENTS-PLAN.md` with exactly these sections, each written from the code at `71d80af`, no proposal language, no new design: (1) the states a payment moves through, from `src/lib/payments/state-machine.ts:30-60`, with who may move it (`user`, `approve`, `complete`, `webhook`, `reconcile`, `admin`) in a table; (2) every place money can move, which is `POST /api/payments/pi/create`, `/approve`, `/complete`, `/recover`, the webhook and `processRefund`, with the guard that stops each one; (3) what the app charges and what it keeps, stated as the code has it: a 10 percent service fee (`TAX_RATE`, `src/lib/pricing.ts:8`) and a 2 percent cashback hard-disabled (`CASHBACK_RATE = 0`, `src/lib/pricing.ts:9-11`), with one line saying there is no 2+2 commission anywhere in the code and that this needs his decision before the catalogue opens; (4) the four manual steps support performs today (mark refunded by hand, close a send by hand, cancel on Pi by hand, and the review marker) and where each is recorded; (5) the open questions only he can answer, copied from the audit's unconfirmed list: whether Pi echoes payment metadata, whether Pi allows one open payment per user, whether Pi stores 7 decimals, whether `created` rows exist in production, and what the 2+2 is meant to be.
- **The test:** none. This PR adds a document. `npm run test` must stay green and unchanged.
- **Do not touch:** any file under `src/`, `prisma/`, `.github/`. No code in this PR.
- **Needs:** code only (reading). No credential, no database.
- **Risk:** a plan that drifts from the code becomes a false record. The check: every claim in it carries a `file:line`, and a reviewer can grep each one.
- **Depends on:** nothing.

---

# Batch 2: payments A, the money-safety core (PR-2: PAY-1 to PAY-6)

## PAY-1: a payment that fails verification is never closed on Pi, so that account stays blocked

- **Where:** `src/lib/payments/reconcile.ts:218` (the `refused` return), header claim at `:16-17`.
- **The change:** in that branch, before returning, two statements. First: `if (!hasVerifiedTx && !piPayment.status?.developer_completed) { try { await cancelPayment(piPaymentId); } catch (err) { logger.warn('[reconcile] cancelPayment failed for a refused payment:', err instanceof Error ? err.message : err); } }`, reusing the existing helper at `:117`. Second, always: `await flagPaymentForReview(payment.id, problems.join('; '))`. Keep the return value and its `problems` array exactly as they are.
- **The test:** `src/lib/payments/reconcile.refused.test.ts`, name `"closes the Pi payment and flags it when verification refuses"`. Mocks `@/lib/db` and `@/lib/pi-network/a2u`; payment with a mismatched amount; asserts `cancelPayment` called once with the Pi identifier, `flagPaymentForReview` called with a string containing `amount mismatch`, and `resolved === 'refused'`. Fails on main: neither is called.
- **Do not touch:** the verified-transaction path above it, `closeOnPi`, the `problems` list or the Sentry capture, and the cron's status filter (that is DATA-4).
- **Needs:** code only. The mocked Pi call means no network.
- **Risk:** cancelling a payment that actually moved money would strand a real transaction. The guard is the `!hasVerifiedTx` condition; the check that catches a regression is the second test case in the same file, `"never cancels when Pi reports a verified transaction"`, asserting `cancelPayment` is not called.
- **Depends on:** nothing.

## PAY-2: the review marker has no reader

- **Where:** `src/app/api/admin/refunds/route.ts:38` (the enum), `:68-77` (the branch); writer at `src/lib/payments/reconcile.ts:67-90`.
- **The change:** add `'review'` to the enum in `querySchema`. In the `where` builder add a branch: `parsed.data.state === 'review' ? { metadata: { path: ['needsReview'], not: Prisma.DbNull } } : …`, ordered before the `requested` branch, and keep the existing `orderBy` and `select`. Update the header comment at `:6` to list `review`.
- **The test:** `src/app/api/admin/refunds/route.test.ts`, name `"state=review lists the payments a human must look at"`. Mocks `requireAdmin` and `prisma.payment.findMany`; asserts a 200 for `?state=review`, that the recorded `where` contains `metadata.path` equal to `['needsReview']`, and that `?state=nonsense` still answers 400. Fails on main: the enum rejects `review` with 400.
- **Do not touch:** the `requested`/`processing`/`refunded` branches, the auth guard, or `flagPaymentForReview`'s write shape (that is PAY-14).
- **Needs:** code only.
- **Risk:** a JSON `path` filter on a column that also holds non-object values throws at query time. The check: the test also covers a payment whose `metadata` is `null`, asserting no throw.
- **Depends on:** nothing.

## PAY-3: a manual mark can refund a second time while an automatic refund is in flight

- **Where:** `src/lib/payments/refund.ts:118` (`refundIneligibleReason({ ...p, refundProcessingAt: null })`).
- **The change:** delete the override, so the line reads `const why = refundIneligibleReason(p);`, exactly as `processRefund` does at `:312`. Nothing else in `markRefundedManually` changes.
- **The test:** `src/lib/payments/refund.manual-claim.test.ts`, name `"refuses a manual mark while a refund is being processed"`. A completed payment with `refundProcessingAt` set and a valid txid; asserts `RefundError` with status 409 and message `A refund is already being processed`, and that `markRefunded` is never called. Fails on main: it succeeds.
- **Do not touch:** the txid reuse check, the audit call, or `markRefunded` itself.
- **Needs:** code only.
- **Risk:** support can no longer close a genuinely stuck claim by hand. The escape hatch stays `mark_manual` after the claim is released, and the check is the second case, `"still allows a manual mark when no claim is held"`.
- **Depends on:** PAY-4 (which makes a held claim visible and dated, so support can tell a live claim from a stranded one).

## PAY-4: a refund claim can be stranded with no record of what happened

- **Where:** `src/lib/payments/refund.ts:320-323` (claim), `:330` (send), `:395` (release).
- **The change:** immediately after `claim.count` is confirmed non-zero and before `sendA2UPayment`, write one event: `await prisma.paymentEvent.create({ data: { paymentId: p.id, fromStatus: 'completed', toStatus: 'completed', actor: `admin:${adminId}`, reason: 'REFUND SEND STARTED', metadata: { amount: p.amount, bookingId: p.bookingId ?? null } } })`. In the release branch at `:395`, write a second event with `reason: 'REFUND SEND FAILED, claim released'` and the error message, before or after the `updateMany` in the same `try`.
- **The test:** `src/lib/payments/refund.claim-window.test.ts`, name `"records the claim before the send so a stranded claim is visible"`. Mocks `sendA2UPayment` to throw a plain `Error`; asserts `paymentEvent.create` was called with `REFUND SEND STARTED` before the send (compare `mock.invocationCallOrder`), and that a `REFUND SEND FAILED` event follows. Fails on main: no event is written at all.
- **Do not touch:** the `A2UPostSubmitError` branch or the "KEEP the claim" rule at `:337-390`; those are correct and must keep their exact reasons.
- **Needs:** code only. A real process kill cannot be simulated here, which is why the row's evidence is the event's existence, not a killed process.
- **Risk:** an extra write inside the money path could itself fail. The check: the test's second case asserts a failing `paymentEvent.create` does not stop the send (wrap it in `.catch(() => undefined)`, as `:355` already does).
- **Depends on:** nothing. PAY-3 uses it.

## PAY-5: the nightly sweep cancels a real booking with no notice, and the user cannot cancel it themselves **[REWRITTEN]**

- **Where:** `src/lib/payments/reconcile.ts:306-323` (cancel then booking update), `src/app/api/bookings/route.ts:369-375` (case 1) and `:418-429` (case 2).
- **The change:** two parts.
  1. In `reconcile.ts`, after the booking `updateMany` at `:318-323`, read the booking code, the user's email and name (one `findUnique` with `select: { bookingCode: true, user: { select: { email: true, name: true } } }`), then call `sendBookingCancellation(user.email, booking.bookingCode, user.name ?? 'Traveller')` from `src/lib/email/notifications.ts:107` through `runAfterResponse`. That function gains a fourth optional parameter `note?: string`, rendered as a new first paragraph inside `baseTemplate` when present: `Your payment was never completed, so the booking was released.` The three existing callers are unchanged because the parameter is optional. No new template, no new function.
  2. In `bookings/route.ts` PATCH, add case 3 before the final refusal: when the booking is `status: 'pending'` and `paymentStatus: 'processing'`, transition its payment from `['pending','approved']` to `cancelled` via `transitionPayment` and set the booking to `status: 'cancelled', paymentStatus: 'failed'`, then return 200 with `{ status: 'cancelled' }`.
- **The test:** `src/lib/payments/reconcile.stale-notice.test.ts`, name `"tells the traveller when the sweep releases their booking"`, asserts the email sender received the booking code and the new sentence; and `src/app/api/bookings/cancel-processing.test.ts`, name `"a traveller can cancel a booking whose payment is still processing"`, asserts 200 and both rows cancelled. Both fail on main.
- **Do not touch:** the one-hour rule, the `cancelPayment` call, the refund rules at `:407-413`, or the `refund_requested` path.
- **Needs:** code only for both tests (the email sender is mocked; nothing is sent).
- **Risk:** case 3 could let a user cancel while Pi is mid-payment. The guard is the payment transition: if `transitionPayment` returns false the route answers 409 and changes nothing. The check is the second test case `"refuses when the payment already completed"`.
- **Depends on:** nothing.

## PAY-6: the displayed Pi total can be less than the amount charged **[REWRITTEN]**

- **Where:** `src/lib/utils.ts:53` (`maximumFractionDigits: 2`, round to nearest), charged value at `src/app/api/payments/pi/create/route.ts:128`, shown at `src/app/[locale]/hotels/[id]/page.tsx:283` and `booking/page.tsx:283`.
- **The change:** in `formatPi`, round up before formatting: `const up = Math.ceil((n - Number.EPSILON) * 100) / 100;` then `new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(up)`. Keep the `π ` prefix and the export name. Then use it at the display sites instead of any local formatter: `src/app/[locale]/booking/page.tsx:283` (`formatPi(booking.amount ?? 0)`) and wherever `src/app/[locale]/hotels/[id]/page.tsx` formats a Pi total for display. `PaymentFlow.tsx:173` and `:231` belong to FE-17's row, not this one.
- **The test:** `src/lib/utils.pi-display.test.ts`, name `"never displays a total smaller than the charge"`. With `process.env.PI_PER_USD = '3.1416'`: `const charged = toPiAmount(109.99, 'USD'); const shown = Number(formatPi(charged).replace(/[^0-9.]/g, '')); expect(shown).toBeGreaterThanOrEqual(charged)`. Also add one case to `src/app/[locale]/hotels/[id]/price-final.test.tsx` that sets `PI_PER_USD` in `beforeEach` and restores it after, since that file currently passes only because the rate is absent.
- **Do not touch:** `formatPiExact` (used where 7 decimals matter), `roundPi`, or the pricing module.
- **Needs:** code only.
- **Risk:** rounding up makes a 2-decimal display differ from the exact charge by up to 0.01 Pi in the user's disfavour, which is the safe direction and is what the test asserts. The check: the same test asserts `shown - charged < 0.01`.
- **Depends on:** nothing.

# Batch 3: payments B (PR-3: PAY-7 to PAY-12)

## PAY-7: the price on screen and the price charged are two different computations **[REWRITTEN]**

- **Where:** `src/app/api/payments/pi/create/route.ts:128` (`toPiAmount(booking.totalPrice, booking.currency)`), the amount shown at `src/app/[locale]/booking/page.tsx:154,283`, the dialog amount at `src/components/PaymentFlow.tsx:86-90`.
- **The change:** code only, no schema. Add `expectedAmount` to the create route's zod body as an optional positive number. After `const paymentAmount = toPiAmount(...)`, add: `if (typeof expectedAmount === 'number' && Math.abs(expectedAmount - paymentAmount) > 1e-9) { return NextResponse.json({ error: 'The Pi price changed. Review the total and confirm again.', amount: paymentAmount }, { status: 409 }); }`. No new prop and no new state: `PaymentFlow` already holds the displayed amount in `booking.amount`, set from `bookingData.piAmount` at `src/app/[locale]/booking/page.tsx:154`. In `src/app/components/PaymentFlow.tsx:83-86`, change the body to `body: JSON.stringify({ bookingId: booking.id, expectedAmount: booking.amount })`. That is the whole client change.
- **The test:** `src/app/api/payments/pi/create/price-drift.test.ts`, name `"refuses when the rate moved between the quote and the click"`. Booking at a known `totalPrice`; call with `expectedAmount` 0.01 Pi off; assert 409, the new message, and that `prisma.payment.create` was never called. Fails on main: the field is ignored and a payment is created.
- **Do not touch:** the reuse path at `:92-101`, the check-in guard, or `toPiAmount` itself.
- **Needs:** code only.
- **Risk:** an old client that does not send `expectedAmount` keeps today's behaviour, which is the point of making it optional. The check is the second case `"still creates a payment when the client sends no expected amount"`.
- **Depends on:** PAY-6 (both touch the display path).

## PAY-8: the webhook can cancel a booking that carries a transaction, and has no tests

- **Where:** `src/app/api/webhooks/pi/route.ts:162-190` (`handlePaymentClosed`), `:84-94` (dedupe), no `route.test.ts` in that directory.
- **The change:** inside `handlePaymentClosed`, before the transaction: `const carriesTransaction = Boolean(payment.transaction?.txid) || payment.transaction?.verified === true;` and `const wrongDirection = Boolean(payment.direction) && payment.direction !== 'user_to_app';`. If either is true: `await flagPaymentForReview(dbPayment.id, carriesTransaction ? 'webhook cancel ignored: a transaction is attached' : 'webhook cancel ignored: wrong direction');` and `return { paymentId: dbPayment.id, status: 'flagged' };`. Otherwise keep the existing transition unchanged.
- **The test:** `src/app/api/webhooks/pi/route.test.ts` (new file), name `"does not cancel a booking whose Pi payment carries a transaction"`. Builds a signed payload with the CI `PI_SECRET_KEY` placeholder, `transaction: { txid: 'abc', verified: true }`, event `payment_cancelled`; asserts 200, `result.status === 'flagged'`, and that `booking.updateMany` was not called. Second case: `"still cancels a payment with no transaction"`. Fails on main: the booking is cancelled.
- **Do not touch:** `handlePaymentCompleted`, the HMAC verification, or the dedupe read (that is DATA-16).
- **Needs:** code only; the payload is signed in the test with a placeholder secret.
- **Risk:** flagging instead of cancelling leaves a payment open on Pi. That is the safe direction and is why the flag is written; the check is that the flagged case also calls `cancelPayment` nowhere, asserted in the test.
- **Depends on:** PAY-1 (same review marker) and DATA-16 (the dedupe, in a later PR, must not remove this test).

## PAY-9: /recover cancels an orphaned Pi payment without checking for a transaction

- **Where:** `src/app/api/payments/pi/recover/route.ts:91-101`.
- **The change:** extend the condition to `!piPayment.status?.developer_completed && !piPayment.status?.cancelled && !piPayment.transaction?.txid && piPayment.transaction?.verified !== true`. When the payment does carry a transaction, return 409 with `{ error: 'This Pi payment carries a transaction. Verify it on Pi before cancelling.', piPaymentId }` and call `flagPaymentForReview` for the linked internal payment if one exists.
- **The test:** `src/app/api/payments/pi/recover/route.test.ts`, name `"refuses to cancel a Pi payment that carries a transaction"`. Asserts 409, `cancelPayment` not called, and the flag written; second case `"cancels a genuinely orphaned payment"` asserts the cancel still happens. Fails on main: it cancels.
- **Do not touch:** the ownership check at `:67-76`, the `hasAnyTransaction` logic that already exists in reconcile, or the response shape for the orphan case.
- **Needs:** code only.
- **Risk:** an orphaned payment with a stray `transaction` object now stays open. The check: the test's second case proves the orphan path still closes.
- **Depends on:** PAY-1.

## PAY-10: A2U refunds are serialised per server instance only

- **Where:** `src/lib/pi-network/a2u.ts:88-95` (module-level `queue`), reason stated at `:19-22`.
- **The change:** keep `runExclusive` as the in-process fast path, and put a database lock around the whole send inside it: `await prisma.$transaction(async (tx) => { await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('va-a2u-send'))`; return fn(); }, { maxWait: 30_000, timeout: 120_000 });` where `fn` is the existing send body. Export nothing new; `sendA2UPayment` keeps its signature.
- **The test:** `src/lib/pi-network/a2u.lock.test.ts`, name `"takes a database lock around every send"`. Mocks `prisma.$transaction` and `$executeRaw`; asserts `pg_advisory_xact_lock` is executed once per send and that the second of two concurrent sends starts after the first resolves. Plus a `tests/db/a2u-lock.test.ts` case, which needs B0-1, that runs two real `$transaction`s and asserts the second waited.
- **Do not touch:** the sequence-number handling, `A2UPostSubmitError`, or the sandbox gate.
- **Needs:** code only for the unit test; the real-concurrency case needs the CI Postgres from B0-1.
- **Risk:** a lock held for a slow send blocks the second refund up to the transaction timeout. The check is the `timeout: 120_000` and the test asserting a timeout surfaces as the existing error, not a hang.
- **Depends on:** B0-1 for the real-concurrency case.

## PAY-11: dead code that would double-pay if wired up

- **Where:** `src/lib/pi-network/platform-api.ts:426-462` (`createA2UPayment`), `MAX_RETRIES = 3` at `:26`.
- **The change:** delete the `createA2UPayment` function and any now-unused import it alone needs. Leave `MAX_RETRIES` in place: the read-only platform calls still use it.
- **The test:** `src/lib/pi-network/platform-api.surface.test.ts`, name `"has no retrying create path"`: `expect(Object.keys(await import('./platform-api'))).not.toContain('createA2UPayment')`. Fails on main.
- **Do not touch:** `makeRequest`, the verify retry constant, or any function the routes call.
- **Needs:** code only.
- **Risk:** something imports it through a deep path. The check: `npx tsc --noEmit` after the deletion, which fails on any dangling import.
- **Depends on:** nothing.

## PAY-12: the wallet balance is a number nothing can spend or pay out **[REWRITTEN]**

- **Where:** `src/lib/payments/finalize.ts:100-106` (the `piBalance` increment), `src/app/[locale]/settings/page.tsx:546`.
- **The change:** two small edits. In `finalize.ts`, wrap the user update: `if (cashback > 0) { await tx.user.update(...) }`. In `settings/page.tsx`, render the balance row only when `piBalance > 0`, and when it renders, label it with the two strings in Appendix A under `pay12.cashbackLabel`.
- **The test:** `src/lib/payments/finalize.cashback-zero.test.ts`, name `"does not touch the balance while cashback is disabled"`: `CASHBACK_RATE` is 0, so assert `tx.user.update` is not called and the returned `cashback` is 0. Fails on main: the update runs with `increment: 0`.
- **Do not touch:** `CASHBACK_RATE` (turning it on is his decision, not a code change), the cashback reversal in `refund.ts`, or the settings page layout beyond that row.
- **Needs:** code only.
- **Risk:** hiding the row could hide a real balance created before this change. The check: the row still renders when `piBalance > 0`, asserted in the settings render test.
- **Depends on:** PAY-15 (both touch the cashback path).

# Batch 4: payments C (PR-4: PAY-13 to PAY-17)

## PAY-13: the audit trail loses the previous status

- **Where:** `src/lib/payments/state-machine.ts:103` (`fromStatus: from.length === 1 ? from[0] : null`).
- **The change:** read the row's status inside the same transaction before the update: `const before = await tx.payment.findUnique({ where: { id: paymentId }, select: { status: true } });` and write `fromStatus: from.length === 1 ? from[0] : (before?.status ?? null)`.
- **The test:** `src/lib/payments/state-machine.from-status.test.ts`, name `"records the real previous status on a multi-from transition"`. A payment at `approved`, a transition from `['pending','approved']`; asserts the created `PaymentEvent.fromStatus === 'approved'`. Second case: a row that no longer exists keeps `null` and the transition still returns false. Fails on main: `null`.
- **Do not touch:** the transition guard itself, the `to` value, or the event's `actor` and `reason`.
- **Needs:** code only.
- **Risk:** an extra read inside every payment transition. The check: the existing state-machine tests must pass unchanged, since the return value does not change.
- **Depends on:** nothing.

## PAY-14: finalizePayment can erase a review marker

- **Where:** `src/lib/payments/finalize.ts:43` (read), `:85-94` (spread write); same shape in `src/lib/payments/reconcile.ts:70-88`.
- **The change:** replace both read-spread-write pairs with one atomic merge. In `finalize.ts`: `await tx.$executeRaw`UPDATE "Payment" SET metadata = COALESCE(metadata, '{}'::jsonb) || ${JSON.stringify({ completedAt: new Date().toISOString(), txid, cashback, requestId, completedVia: source })}::jsonb WHERE id = ${paymentId}`;` and drop the `metadata` key from the `payment.update` above it. In `reconcile.ts`, the same for `flagPaymentForReview`: `await prisma.$executeRaw`UPDATE "Payment" SET metadata = COALESCE(metadata, '{}'::jsonb) || ${JSON.stringify({ needsReview: { reason, since: previous?.since ?? now, lastCheckedAt: now } })}::jsonb WHERE id = ${paymentId}`;`. `previous` is still read first; the read no longer overwrites anything.
- **The test:** `src/lib/payments/finalize.metadata-merge.test.ts`, name `"merges metadata instead of overwriting it"`. Captures the `$executeRaw` call and asserts the statement contains `||` and the JSON parameter holds only the new keys, and that no `payment.update` carries a `metadata` object spread. Plus `tests/db/payment-metadata-merge.test.ts` (needs B0-1): write `needsReview` on a row, run finalize, assert both `needsReview` and `txid` are present. Fails on main: the second write wins and the marker is gone.
- **Do not touch:** the txid-reuse guard, the lagging-approval recording, or the booking and balance updates in the same transaction.
- **Needs:** code only for the unit test; the real merge case needs the CI Postgres.
- **Risk:** raw SQL inside a Prisma transaction bypasses the type layer. The check is the db test above plus `npx tsc --noEmit`; the column name is quoted exactly `"Payment"` and `metadata`.
- **Depends on:** B0-1 for the db case.

## PAY-15: a refund request takes the cashback even when no refund is ever sent

- **Where:** `src/app/api/bookings/route.ts:455-479` (reversal at request), `src/lib/payments/refund.ts:88-110` (`markRefunded`, where it belongs).
- **The change:** delete the whole cashback block from the PATCH transaction (the `meta`, `cashback`, `owner`, `reversed` reads and both writes), keeping the `refundRequestedAt`/`refundReason` write and the event. In `markRefunded`, inside the existing transaction and after the status transition, add: read the payment's `metadata.cashback`, and if it is a positive finite number and `metadata.cashbackReversed` is not already set, `tx.user.update({ data: { piBalance: { decrement: roundPi(Math.min(cashback, currentBalance)) } } })` and merge `cashbackReversed` and `cashbackReversedAt` into the metadata with the atomic merge from PAY-14.
- **The test:** `src/app/api/bookings/refund-no-reversal.test.ts`, name `"a refund request does not touch the balance"`: assert no `user.update` in the transaction and that `metadata.cashbackReversed` is absent afterwards. And `src/lib/payments/refund.reversal.test.ts`, name `"reverses the cashback once, when the refund is recorded"`: two calls, assert one decrement. Both fail on main.
- **Do not touch:** the `status: 'confirmed'` and `startDate: { gt: new Date() }` conditions on the request, or the refund eligibility rules.
- **Needs:** code only.
- **Risk:** moving a write into the refund path could break the refund when the balance is 0. The check: the reversal is capped at the current balance and skipped when that is 0, asserted as a third case.
- **Depends on:** PAY-14 (the metadata merge), PAY-12 (the cashback path).

## PAY-16: stale copy in the refund email

- **Where:** `src/lib/email/notifications.ts:148`.
- **The change:** replace that sentence with: `This needs to be refunded from the Pi Wallet, then recorded with mark_manual (automatic sending only runs when REFUNDS_AUTO_SEND is on).` Leave the surrounding HTML and the recipient logic alone.
- **The test:** `src/lib/email/refund-request-copy.test.ts`, name `"the refund email no longer claims there is no automated path"`: mock the sendgrid client, call `sendRefundRequestEmail`, assert the body contains `REFUNDS_AUTO_SEND` and does not contain `no automated refund path`. Fails on main.
- **Do not touch:** any other template, the `sendEmail` signature, or the ADMIN_EMAIL guard (that is PAY-17).
- **Needs:** code only; the mail client is mocked.
- **Risk:** none beyond the copy itself; the check is the assertion above.
- **Depends on:** nothing.

## PAY-17: the refund queue has no UI and one optional push **[REWRITTEN]**

- **Where:** `src/app/api/admin/refunds/route.ts` (API only), `src/app/api/bookings/route.ts:493-512` (email only when `ADMIN_EMAIL` is set).
- **The change:** three parts. (1) New file `src/app/[locale]/admin/refunds/page.tsx`: a server component that calls `requireAdmin()`, reads the same two states as the API (`requested` and, after PAY-2, `review`) with `prisma.payment.findMany` and the same `select`, and renders a table of booking code, amount, requested at, state, with a link to `/[locale]/bookings`. No client JS, no mutations in this row. (2) In `src/app/[locale]/profile/page.tsx`, append to the `menu` array at `:43-48`: `...(session?.user?.role === 'admin' ? [{ Icon: Receipt, label: p.menuAdminRefunds, href: `/${locale}/admin/refunds` }] : [])`, importing `Receipt` from `lucide-react` and reading `session` from the `useSession()` call already at `:29`. Add `menuAdminRefunds` to the profile group in `en.ts` and `ar.ts` using Appendix A. (3) In `bookings/route.ts`, in the `else` branch where `ADMIN_EMAIL` is missing, write `prisma.auditLog.create({ data: { action: 'refund_request_no_admin_email', entityType: 'payment', entityId: payment?.id ?? bookingId, changes: JSON.stringify({ bookingId }) } })` so the request is not silent.
- **The test:** `src/app/[locale]/admin/refunds/page.test.tsx`, name `"renders the queue for an admin and refuses everyone else"`: with `requireAdmin` mocked to resolve an admin, assert the booking code appears; with it mocked to throw, assert the page renders nothing sensitive. Plus `src/app/api/bookings/refund-orphan-audit.test.ts` asserting the audit row when `ADMIN_EMAIL` is unset. Fails on main: the page does not exist.
- **Do not touch:** the API route's shape, the email path, or the bookings PATCH response.
- **Needs:** code only.
- **Risk:** a new admin surface is a new place to leak payment data. The check: the page selects only booking code, amount, timestamps and state, and the non-admin test asserts no amount is rendered.
- **Depends on:** PAY-2 (`state=review`), PAY-5 (the email helper).

---

# Batch 5: data A (PR-5: DATA-1, DATA-2, DATA-3, DATA-4, DATA-5, DATA-6, DATA-15, DATA-16)

## DATA-1: a room can be re-sold while an unpaid booking is still payable **[REWRITTEN]**

- **Where:** `src/app/api/payments/pi/create/route.ts:104-130` (no inventory check), the only locked aggregate at `src/app/api/bookings/route.ts:286-309`, hold length at `:41`.
- **The change:** in the create route, after the active-payment check and before `toPiAmount`, run the identical aggregate the bookings route runs at `:290-303`, inside the same advisory lock, excluding this booking's own row. Exactly: `const fits = await prisma.$transaction(async (tx: Prisma.TransactionClient) => { await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${booking.hotelId}))`; const overlapping = await tx.booking.aggregate({ where: { hotelId: booking.hotelId, roomType: booking.roomTypeLabel, id: { not: booking.id }, startDate: { lt: booking.endDate }, endDate: { gt: booking.startDate }, OR: [{ status: { in: ['confirmed', 'refund_requested'] } }, { status: 'pending', paymentStatus: 'processing' }, { status: 'pending', createdAt: { gt: new Date(Date.now() - PENDING_HOLD_MS) } }] }, _sum: { rooms: true } }); return (overlapping._sum.rooms ?? 0) + (booking.rooms ?? 1) <= hotelRoomTotal; });`. `hotelRoomTotal` is `hotel.rooms` and `roomTypeLabel` is the label the booking row already stores, both read exactly as `bookings/route.ts` reads them. On `!fits`, return 409 `{ error: 'This room is no longer available' }`. Move `PENDING_HOLD_MS` out of `bookings/route.ts:41` into a new `src/lib/bookings/hold.ts` and import it in both routes.
- **The test:** `tests/db/inventory-payment-race.test.ts` (needs B0-1), name `"a payment is refused when the last room was taken after the booking was made"`: seed one room, booking A pending and expired (createdAt 2h ago), booking B confirmed; call the create route's handler with A; assert 409 and no Payment row. Unit companion `src/app/api/payments/pi/create/inventory.test.ts` with mocked prisma asserting the lock statement is executed before the count.
- **Do not touch:** the reuse path, the check-in guard, `toPiAmount`, or the bookings create path's own aggregate.
- **Needs:** code, plus the CI Postgres for the race case.
- **Risk:** the extra lock on the payment path can serialise checkouts for a popular hotel. The check is the `maxWait`/`timeout` from DATA-6 and a test asserting a lock timeout returns 409, not 500.
- **Depends on:** DATA-6 (transaction timeouts), B0-1.

## DATA-2: the AI routes can still be cut off before their own refund path runs

- **Where:** `src/app/api/plan/generate/route.ts:28` and `src/app/api/ai/travel/route.ts:45` (`maxDuration = 60`), `src/lib/plan/generate.ts:41-52` (`TOTAL_TIMEOUT_MS = 50_000`, `ATTEMPT_RESERVE_MS`, `MIN_ATTEMPT_MS`, one shared deadline at `:352`), `src/app/api/ai/travel/route.ts:47-50` (`FETCH_TIMEOUT_MS 15s`, `GEMINI_TIMEOUT_MS 8s`, two Gemini models).
- **The change:** first measure, then one code change. The measurement is a test that computes the worst case from the constants and asserts it is below `maxDuration`: for the plan path `TOTAL_TIMEOUT_MS + ATTEMPT_RESERVE_MS`; for the chat path `GEMINI_MODELS.length * GEMINI_TIMEOUT_MS + FETCH_TIMEOUT_MS`. If either exceeds `maxDuration * 1000`, lower the constant that overflows, and only that one. Second, the durable part: before the AI call, write `prisma.auditLog.create({ action: 'ai_budget_reserved', entityType: 'ai', entityId: `${route}:${userId}:${requestId}`, changes: JSON.stringify({ cost, at: new Date().toISOString() }) })`, and in the `finally` where `refundAiBudget` runs, also write `ai_budget_released` for the same entity. A killed function then leaves a reservation with no release, which is visible and sweepable, instead of a silently burned day.
- **The test:** `src/app/api/plan/generate/budget-ceiling.test.ts`, name `"the internal budget fits inside maxDuration"`, importing the constants and asserting the sums above; and `src/app/api/ai/travel/budget-reservation.test.ts`, name `"a reservation is written before the call and released after a refusal"`. Both fail on main: no test computes the sum, no reservation is written.
- **Do not touch:** `refundAiBudget`/`refundAiUserBudget` and their existing call sites, the daily ceiling logic, or the model lists.
- **Needs:** code only.
- **Risk:** the audit-log writes add two writes per AI request. The check: both are wrapped in `.catch(() => undefined)` so a failed reservation never fails the request, asserted in the test.
- **Depends on:** nothing.

## DATA-3: production schema changes are `prisma db push` on every build, with no migration history **[REWRITTEN]**

- **Where:** `package.json:17` (`build` ends with `node scripts/sync-db.mjs`), `scripts/sync-db.mjs:133`, no `prisma/migrations/`, `prisma/manual-migrations/003_baseline_instructions.md`.
- ****The change:** the executor generates and commits the baseline SQL, which needs no database: `npx prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script > prisma/migrations/0001_baseline/migration.sql`. The one step that is his, not the executor's, is `npx prisma migrate resolve --applied 0001_baseline` against production; the row reports that line for him rather than running it. The code half, which does not need production: the generated `prisma/migrations/0001_baseline/migration.sql` is committed, change `build` to `prisma generate && next build`, add `"db:deploy": "prisma migrate deploy"`, and reduce `scripts/sync-db.mjs` to its partial-index verification only (delete the `db push` call at `:133`, keep the index check and `tests/sync-db.test.ts`).
- **The test:** `tests/sync-db.test.ts` gains a case named `"the build does not push the schema"`: reads `package.json` and asserts `scripts.build` does not contain `sync-db` and that `sync-db.mjs` contains no `db push`. Fails on main.
- **Do not touch:** the index verification and its test, `prisma/schema.prisma` (no schema change in this row), or `vercel-build`.
- **Needs:** code; the production baseline step is his to run, and the row stops and reports it rather than doing it.
- **Risk:** a baseline that does not match production makes every later `migrate deploy` fail. The check: `npx prisma migrate diff --from-url $DATABASE_URL --to-schema-datamodel prisma/schema.prisma` prints "No difference" before the baseline is resolved, and that command is his to run, not the executor's.
- **Depends on:** B0-1 (a database to test the migration against).

## DATA-4: the payment safety-net cron cannot see status `created`

- **Where:** `src/app/api/cron/reconcile-payments/route.ts:74` (`in: ['pending','approved']`), `src/lib/payments/reconcile.ts:231` (`allowedFrom: ['pending','approved']`).
- **The change:** add `'created'` to both lists, and to the claim's `where` at `cron/.../route.ts:94`. Nothing else.
- **The test:** `src/app/api/cron/reconcile-payments/route.test.ts` (extend the existing file if present), name `"the sweep sees a payment in created"`: mock `prisma.payment.findMany`, assert the `where.status.in` contains `created`; and `src/lib/payments/reconcile.created.test.ts` asserting a `created` row is finalized when Pi reports a verified transaction.
- **Do not touch:** the cron's auth, the claim's `updatedAt` rotation, or the batch size.
- **Needs:** code only.
- **Risk:** sweeping `created` rows could touch legacy rows nobody expects. The check: the sweep's action on such a row is the existing pending path, and the test asserts a `created` row with no transaction is cancelled rather than finalized.
- **Depends on:** nothing.

## DATA-5: no pooler or connection settings, and no timeouts on the database path

- **Where:** `src/lib/db.ts:8-12`, `.env.example:23-26`.
- **The change:** in `db.ts`, add `transactionOptions: { maxWait: 10_000, timeout: 15_000 }` to the `PrismaClient` constructor, keep the `log` line as it is, and export the values as named constants `TX_MAX_WAIT_MS` and `TX_TIMEOUT_MS`. In `.env.example`, append the pooler guidance as a comment: for the 6543 pooler `?pgbouncer=true&connection_limit=1&pool_timeout=20`, for the direct 5432 URL no parameters. No environment change is made by this row.
- **The test:** `src/lib/db.test.ts`, name `"the client is built with explicit transaction limits"`: mock `@prisma/client`, import the module fresh, assert the constructor received `transactionOptions` with those two numbers. Fails on main.
- **Do not touch:** the global singleton pattern, or `.env` files.
- **Needs:** code only.
- **Risk:** a 15s transaction timeout is longer than the platform default and could hold a connection. The check: DATA-6's tests assert the advisory-lock path finishes inside it, and the constant is named so it can be tuned in one place.
- **Depends on:** DATA-6 (same file pair, ship together).

## DATA-6: every interactive transaction runs on Prisma's defaults

- **Where:** `src/app/api/bookings/route.ts:288-309`, `src/lib/payments/finalize.ts:31`, `src/lib/payments/refund.ts:90`, `src/app/api/reviews/route.ts:85`.
- **The change:** pass the exported constants to each of those four calls: `prisma.$transaction(fn, { maxWait: TX_MAX_WAIT_MS, timeout: TX_TIMEOUT_MS })`. Then map the two Prisma timeout codes where the bookings route already catches errors (`:327-347`): `P2028` and `P2034` return 409 `{ error: 'That room was taken while you were booking. Try again.' }` and `P2024` returns 503 with `Retry-After: 2`.
- **The test:** `src/app/api/bookings/transaction-timeout.test.ts`, name `"a transaction timeout is a 409, not a 500"`: mock `$transaction` to reject with `{ code: 'P2028' }`, assert 409 and the new message; second case `P2024` → 503. And `src/lib/db.test.ts` (from DATA-5) asserting the constants reach each call.
- **Do not touch:** the advisory-lock SQL, the inventory conditions, or the booking create response shape on success.
- **Needs:** code only.
- **Risk:** a longer timeout means a slower failure under load. The check: the 409 path is what the user sees, and the test asserts the response time is not part of the contract.
- **Depends on:** DATA-5.

## DATA-15: the health probe runs 16 queries per request with no per-query timeout

- **Where:** `src/app/api/health/route.ts:32-40` (`probe`), `:104-128` (the sixteen probes), rate limit already at `:88`.
- **The change:** give `probe` a bound: `async function probe(read: () => Promise<unknown>, ms = 2000) { try { return await Promise.race([read().then(() => 'ok').catch(() => 'error'), new Promise<string>((r) => setTimeout(() => r('timeout'), ms))]); } catch { return 'error'; } }`. Keep the sixteen probes on the default path (Railway reads it and the schema check is deliberate) but run them with `ms = 2000` and, when any result is `'timeout'`, answer 503 with `status: 'degraded'` and a `timedOut: [names]` list. Add a per-instance memo: `let lastResult: { at: number; body: unknown } | null` reused for 10 seconds, cleared on any non-healthy result.
- **The test:** `src/app/api/health/route.test.ts`, name `"a hung query answers 503 instead of hanging"`: mock one probe's model call to never resolve, assert the response arrives with 503 and names that table; second case asserts the memo serves the second request without new queries.
- **Do not touch:** the `?pi=1` branch, the rate limit, or the response keys Railway reads (`status`, HTTP code).
- **Needs:** code only.
- **Risk:** a 2s bound can mark a slow-but-working database degraded. The check: the timeout is a named constant `PROBE_TIMEOUT_MS` and the memo prevents a flapping 503 from repeated probes.
- **Depends on:** nothing.

## DATA-16: webhook dedupe is a non-atomic read-then-write on an unindexable column **[REWRITTEN]**

- **Where:** `src/app/api/webhooks/pi/route.ts:84-94` (the `findFirst` with `changes: { contains: … }`), the marker write at `:113-122`.
- **The change:** code only, no schema. Replace the read with an atomic insert: `try { await prisma.auditLog.create({ data: { action: 'pi_webhook_claimed', entityType: 'payment', entityId: `${payment.identifier}:${event}`, changes: JSON.stringify({ event }) } }); } catch (err) { if (isUniqueViolation(err)) { return NextResponse.json({ success: true, message: 'Already processed', requestId }); } throw err; }`. Take a `pg_advisory_xact_lock` around the read-then-write, keyed on the payment and the event: `await prisma.$transaction(async (tx) => { await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${payment.identifier + ':' + event}))`; const existing = await tx.auditLog.findFirst({ where: { action: 'pi_webhook_processed', entityType: 'payment', entityId: payment.identifier, changes: { contains: `"event":"${event}"` } } }); if (existing) { return 'duplicate' as const; } return 'proceed' as const; })`, with the existing processing running after it. No schema change in this row: the unique index `@@unique([action, entityType, entityId])` goes into `docs/schema-proposal.md` as a later improvement and is not applied here.
- **The test:** `tests/db/webhook-dedupe.test.ts` (needs B0-1), name `"two concurrent deliveries of the same event process once"`: fire the handler twice in parallel with the same identifier and event, assert one processed and one "Already processed", and one `pi_webhook_processed` row.
- **Do not touch:** the HMAC verification, the event switch, or `handlePaymentClosed` (that is PAY-8).
- **Needs:** code, plus the CI Postgres for the concurrency case.
- **Risk:** the lock serialises all webhook deliveries for one payment, which is the intent. The check: the test asserts a different identifier is not blocked.
- **Depends on:** B0-1.

# Batch 6: data B (PR-6: DATA-8 to DATA-14)

## DATA-8: A2U is serialised per server instance only

- **Where:** `src/lib/pi-network/a2u.ts:88-95`. **This is the same code as PAY-10.**
- **The change:** none of its own. PAY-10 applies the fix. This row is the data-lane verification only, so the executor must not apply a second change here: when it reaches this row it confirms PAY-10 landed and runs the db test below.
- **The test:** `tests/db/a2u-lock.test.ts`, name `"two sends in two transactions serialise on the advisory lock"` (the case PAY-10's row names). If PAY-10 is not in the tree, stop this row and report it.
- **Do not touch:** `a2u.ts` in this row.
- **Needs:** the CI Postgres from B0-1.
- **Risk:** applying the change twice. The check is that `grep -c pg_advisory_xact_lock src/lib/pi-network/a2u.ts` returns exactly 1.
- **Depends on:** PAY-10, B0-1.

## DATA-9: the admin's only signal that a refund was requested is a fire-and-forget email

- **Where:** `src/lib/email/notifications.ts:41-52` (`sendEmail`), `src/app/api/bookings/route.ts:496-512` (`runAfterResponse`).
- **The change:** `sendEmail` gets a bound and a record. Wrap the send: `const sent = await Promise.race([sgMail.send(msg).then(() => true).catch(() => false), new Promise<boolean>((r) => setTimeout(() => r(false), 10_000))]);`. When `sent` is false, write `prisma.auditLog.create({ data: { action: 'email_failed', entityType: 'email', entityId: type, changes: JSON.stringify({ to: redact(to), subject, at: new Date().toISOString() }) } })`, where `redact` keeps only the domain. Add a sweep at the top of the existing cron route: select up to 5 `email_failed` rows older than 5 minutes with no `email_retried` sibling, re-send the one template that matters here (the refund request), and write `email_retried` or a second `email_failed` with an incremented `attempts`.
- **The test:** `src/lib/email/notifications.retry.test.ts`, name `"a timed-out send is recorded so the cron can retry it"`: mock `sgMail.send` to never resolve, use fake timers, assert `sendEmail` resolves false at 10s and the `email_failed` row was written with a redacted address. Plus `src/app/api/cron/reconcile-payments/email-retry.test.ts` asserting one retry per run.
- **Do not touch:** the templates, the `ADMIN_EMAIL` guard, or `runAfterResponse`'s signature.
- **Needs:** code only; the mail client is mocked, nothing is sent.
- **Risk:** a retry loop that sends the same email twice. The check: the `email_retried` marker is written before the retry, and the test asserts a second cron run does nothing.
- **Depends on:** nothing.

## DATA-10: `.env.example` documents a provider no code reads

- **Where:** `.env.example:141-142` (the Resend block), `:194` (`SENDGRID_API_KEY or RESEND_API_KEY`).
- **The change:** delete the Resend block and remove `or RESEND_API_KEY` from the required line, so the file documents only SendGrid, which is what `notifications.ts:16-20` reads.
- **The test:** `tests/env-example.test.ts`, name `"documents only the email provider the code reads"`: read `.env.example`, assert it does not contain `RESEND_API_KEY`, and assert every `*_API_KEY` it names appears somewhere under `src/`.
- **Do not touch:** any other variable in the file, or `src/types/env.d.ts` (that is DATA-11 and PI-11).
- **Needs:** code only.
- **Risk:** someone's deployment uses Resend today. The check: `grep -rn RESEND src/` returns nothing, so no code path can be using it.
- **Depends on:** nothing.

## DATA-11: the chat assistant refuses to run without a Gemini key even when OpenAI is configured

- **Where:** `src/app/api/ai/travel/route.ts:227-231`.
- **The change:** replace the condition with `if (!GEMINI_API_KEY && !process.env.OPENAI_API_KEY)`, and change the returned message to `AI service not available`. Everything below it already handles a missing Gemini key: the model loop at `:254` yields no models and the OpenAI branch at `:288` runs.
- **The test:** `src/app/api/ai/travel/openai-only.test.ts`, name `"answers with only an OpenAI key configured"`: `GEMINI_API_KEY` deleted, `OPENAI_API_KEY` set, `fetch` mocked to return a valid OpenAI completion; assert 200 and a message in the body. Second case: neither key → 500 with the same message as today.
- **Do not touch:** the budget charge and its refund, the timezone resolution, or the model list.
- **Needs:** code only; `fetch` is mocked.
- **Risk:** an OpenAI-only deployment now reaches a path that has never run in production. The check: the mocked 200 in the test, and the route's existing failure detail at `:328-332` names which provider failed.
- **Depends on:** nothing.

## DATA-12: review rating recomputation loses concurrent writes

- **Where:** `src/app/api/reviews/route.ts:84-118` (aggregate then update inside the transaction).
- **The change:** replace the `_avg`/`_count` aggregate and the following `tx.hotel.update` (and its attraction/restaurant twins) with one statement each, inside the same transaction: `await tx.$executeRaw`UPDATE "Hotel" SET rating = COALESCE((SELECT ROUND(AVG(rating)::numeric, 1) FROM "Review" WHERE "itemId" = ${data.itemId} AND "itemType" = 'hotel'), 0), "reviewCount" = (SELECT COUNT(*) FROM "Review" WHERE "itemId" = ${data.itemId} AND "itemType" = 'hotel') WHERE id = ${data.itemId}``, with the same shape for `Attraction` and `Restaurant`.
- **The test:** `tests/db/review-rating-concurrency.test.ts` (needs B0-1), name `"two reviews submitted together leave the stored rating equal to the rows"`: insert two reviews in parallel, then assert `hotel.rating` equals the average of the two and `reviewCount` is 2. Fails on main: one write is lost.
- **Do not touch:** the review insert, the validation, or the transaction boundary.
- **Needs:** the CI Postgres.
- **Risk:** raw SQL with a table name chosen by `itemType` invites injection. The check: the table name is selected from a literal map (`{ hotel: 'Hotel', attraction: 'Attraction', restaurant: 'Restaurant' }`) and never from the request body, asserted by a test that passes `itemType: 'hotel"; DROP TABLE'` and expects a 400 from the zod enum.
- **Depends on:** B0-1.

## DATA-13: `flagPaymentForReview` is a non-atomic read-modify-write

- **Where:** `src/lib/payments/reconcile.ts:70-88`. **Same code as PAY-14.**
- **The change:** none of its own; PAY-14 replaces the spread write with the `||` merge. This row exists so the data-lane count is honest, and the executor confirms PAY-14 landed.
- **The test:** the `tests/db/payment-metadata-merge.test.ts` case from PAY-14, run again with a marker written by `flagPaymentForReview` while `finalizePayment` is mid-transaction.
- **Do not touch:** `reconcile.ts` in this row.
- **Needs:** the CI Postgres.
- **Risk:** double application. The check is that `reconcile.ts` contains no `...(meta` spread after PAY-14.
- **Depends on:** PAY-14, B0-1.

## DATA-14: `scripts/setup-db.sh` cannot do what it claims, and the seed is not idempotent

- **Where:** `scripts/setup-db.sh:41` (`prisma migrate deploy` with no migrations), `:45` (seed), `prisma/seed.ts:23-36` and `:133-149` (`create`, not `upsert`), no transaction around the seed.
- **The change:** in `setup-db.sh`, line 41 becomes `npx prisma migrate deploy` only after DATA-3 adds `prisma/migrations/`; until then it becomes `npx prisma db push --skip-generate` with a printed warning that this is a development path. In `prisma/seed.ts`, replace every `create` with `upsert` keyed on the natural key it already has (`email` for users, `slug` for cities, `id` for hotels and room types), and wrap the whole body in one `prisma.$transaction(async (tx) => { … })` using `tx` throughout.
- **The test:** `tests/db/seed-idempotent.test.ts` (needs B0-1), name `"seeding twice leaves the same rows"`: run the seed twice, assert identical counts for user, city, hotel, room type, and that the second run throws nothing.
- **Do not touch:** the seeded values themselves, or the admin account guard (002's `admin@vatravel.com` question belongs to the auth lane and is not reopened here).
- **Needs:** the CI Postgres.
- **Risk:** an upsert keyed wrongly would silently duplicate. The check: the test's counts, and a second assertion that no city name appears twice.
- **Depends on:** DATA-3, B0-1.

---

# Batch 7: security (PR-7: SEC-H1, SEC-M1, SEC-M4, SEC-M5, SEC-L1, SEC-L2, SEC-L4)

## SEC-H1: the CSP is still report-only on mainnet, and the session token is still a JS-readable bearer **[REWRITTEN]**

- **Where:** `src/lib/security/csp.ts`, `src/middleware.ts:278-281`, `next.config.mjs:86-88`.
- **The change:** two parts, the second is the one that matters. (1) Build a nonce per request in the middleware (`crypto.randomUUID()` base64), pass it to the layout through the `x-nonce` request header, and emit `Content-Security-Policy` (enforcing, not `-Report-Only`) on every host with `script-src 'self' 'nonce-<n>' https://app-cdn.minepi.com https://sdk.minepi.com`. Keep `frame-ancestors` exactly as it is, add `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`. Keep `Content-Security-Policy-Report-Only` with the identical policy value for one release so violations still arrive, and put `report-uri /api/csp-report` in both headers. (2) New route `src/app/api/csp-report/route.ts` accepting the report POST, writing one `AuditLog` row with `action: 'csp_violation'` and the blocked URI truncated to 200 characters and stripped of query strings.
- **The test:** `src/lib/security/csp.enforce.test.ts`, name `"every host gets an enforcing policy with a nonce"`: call the header builder for the mainnet host, the testnet host and an unknown host; assert the key is `Content-Security-Policy`, that `script-src` contains `'nonce-`, and that `object-src 'none'` and `base-uri 'self'` are present. Plus `src/app/api/csp-report/route.test.ts` asserting a malformed report answers 204 and writes nothing.
- **Do not touch:** `frame-ancestors` (Pi requires that exact list), the image host allowlist, or `X-Frame-Options` (the repo has none, deliberately).
- **Needs:** code only.
- **Risk:** an enforcing policy breaks the Pi SDK or Next's inline bootstrap and the app stops signing in. The check is the report-only data from the last release plus the B0-2 harness, which must pass on `/en`, `/ar`, `/en/auth/signin` with the policy on. If either fails, the row stops and reports rather than shipping the enforcement.
- **Depends on:** B0-2.

## SEC-M1: three rate-limit tiers are dead code

- **Where:** `src/lib/rate-limit.ts:32` (`auth`), `:53` (`login`), `:54` (`loginEmail`); the sign-in route is already limited with `piVerify` at `src/app/api/auth/[...nextauth]/route.ts:49-56`.
- **The change:** delete those three entries from `TIERS`. Leave `piVerify`, `payment`, `paymentIp`, `ai`, `plan`, `search` untouched.
- **The test:** `src/lib/rate-limit.tiers.test.ts`, name `"every tier has a call site"`: import `TIERS`, walk `src/**/*.{ts,tsx}` with `fs`, and assert each key appears in a `checkRateLimit(...)` call. Fails on main for the three deleted keys.
- **Do not touch:** the limiter itself, the fallback when Redis is absent, or the sign-in route's tier.
- **Needs:** code only.
- **Risk:** deleting a tier a future route expects. The check is the test above, which fails the moment a route references a missing tier at build time as well (`tsc`).
- **Depends on:** nothing.

## SEC-M4: the rate-limit key trusts a header the client can set

- **Where:** `src/lib/rate-limit.ts:130-137`.
- **The change:** `const onVercel = Boolean(process.env.VERCEL); const platformIp = onVercel ? (h.get('x-vercel-forwarded-for') || h.get('x-real-ip')) : null; const chain = h.get('x-forwarded-for')?.split(',').map((s) => s.trim()).filter(Boolean) ?? []; return platformIp || chain[chain.length - 1] || 'unknown';`. That is: trust the platform headers only on Vercel, and otherwise take the last hop, which is the one the proxy appended.
- **The test:** `src/lib/rate-limit.key.test.ts`, name `"ignores a spoofed x-real-ip off Vercel"`: delete `process.env.VERCEL`, send `x-real-ip: 1.2.3.4` and `x-forwarded-for: 9.9.9.9, 5.5.5.5`, assert the key contains `5.5.5.5`; second case with `VERCEL=1` asserts the platform header wins.
- **Do not touch:** the limiter's window logic or the Redis key prefix.
- **Needs:** code only.
- **Risk:** on a host that does not append to `x-forwarded-for`, every request shares one key. The check: the second test case asserts a missing header falls back to `'unknown'` and still limits, rather than failing open.
- **Depends on:** nothing.

## SEC-M5: zod 3.22.4 carries a memory-exhaustion advisory, and zod validates every route **[REWRITTEN]**

- **Where:** `package.json:69` (`"zod": "3.22.4"`), the four call sites that print `error.errors[0]`.
- **The change:** `npm install zod@^4`, then change every `error.errors` to `error.issues` (grep `errors[0]` under `src/`), No other source change: a deprecation warning is a warning, not an error, and no schema's bounds change. If the build fails for a reason this row does not name, stop and report it.
- **The test:** `src/lib/validation/zod-major.test.ts`, name `"validation runs on zod 4"`: assert `require('zod/package.json').version` starts with `4.`; plus one route test per public POST that sends a body with a 100k-element array and asserts a 400, not a 500 or a timeout.
- **Do not touch:** any schema's constraints, the error messages the UI shows, or `zodResolver` wiring.
- **Needs:** code only; `npm install` runs locally and in CI, no credential.
- **Risk:** a major bump changes error shapes in ways the UI prints. The check: the full suite plus the B0-2 harness on the two forms that show validation errors (review, search).
- **Depends on:** nothing.

## SEC-L1: 23 advisories, and no audit step in CI **[REWRITTEN]**

- **Where:** `package.json` (dependency tree), `.github/workflows/deploy.yml` (no audit step).
- **The change:** add `scripts/audit-gate.mjs` that runs `npm audit --json --omit=dev`, exits 1 when any `high` or `critical` advisory is on a runtime dependency, and prints the dev-only ones as a note. Add a CI step `Run dependency audit` running it after `npm ci`. Then the upgrade rule, with nothing left to judge: run `npm audit fix` with no `--force` and no `--legacy-peer-deps`. Whatever it resolves, commit. For every runtime advisory it leaves, write one line in `docs/SECURITY-ADVISORIES.md` naming the package, the advisory id and the version a fix needs. No major bump in this row.
- **The test:** `tests/audit-gate.test.ts`, name `"the gate fails on a runtime high and passes on a dev-only one"`: feed the script two fixture JSON reports (`tests/fixtures/audit-runtime-high.json`, `tests/fixtures/audit-dev-only.json`) via `--report` and assert the exit codes. Fails on main: no script.
- **Do not touch:** the lockfile beyond what the upgrades need, and no `--force` install.
- **Needs:** code and network for `npm audit` locally; CI has it.
- **Risk:** a gate that fails on every build because of the four dev criticals. The check is `--omit=dev` plus the fixture test proving a dev-only critical passes.
- **Depends on:** nothing. This row now runs before SEC-M5, so the gate exists before the zod bump and catches a regression from it.

## SEC-L2: React Query devtools ship to production

- **Where:** `src/components/providers/query-provider.tsx:25`, `package.json:43`.
- **The change:** render it only when `process.env.NODE_ENV === 'development'`, and move `@tanstack/react-query-devtools` from `dependencies` to `devDependencies`.
- **The test:** `src/components/providers/query-provider.test.tsx`, name `"does not render the devtools in a production build"`: set `NODE_ENV` to `production`, render the provider, assert the devtools element is absent; second case with `development` asserts it is present. Plus `tests/deps.test.ts` asserting the package is in `devDependencies`.
- **Do not touch:** the QueryClient defaults or the provider's children.
- **Needs:** code only.
- **Risk:** a devtools import that a production build still pulls in. The check: `npm run build` and grep the client bundle for `ReactQueryDevtools`.
- **Depends on:** nothing.

## SEC-L4: the public review list hands out reviewer user ids

- **Where:** `src/app/api/reviews/route.ts:151-153` (`select: { id: true, name: true, image: true }`).
- **The change:** `select: { name: true, image: true }`.
- **The test:** `src/app/api/reviews/route.test.ts`, name `"does not return reviewer user ids"`: mock `prisma.review.findMany`, call GET, assert no object in the response has a `user.id` key and that `name` and `image` survive.
- **Do not touch:** the pagination, the rating shape, or the POST handler.
- **Needs:** code only.
- **Risk:** the UI might key rows on `user.id`. The check: grep the review components for `user.id`; `ReviewsSection.tsx` keys on `review.id`, and the test above fails loudly if a consumer needed it.
- **Depends on:** nothing.

---

# Batch 8: auth (PR-8: AUTH-2, AUTH-3, AUTH-5, AUTH-6, AUTH-8, AUTH-9, AUTH-10)

## AUTH-2: the session token is persisted in localStorage

- **Where:** `src/lib/auth/session-token-client.ts:20,50-58,61-69` (write, reload, clear), CSP half already done in `src/lib/security/csp.ts`.
- **The change:** stop persisting. Replace the `localStorage.setItem` / `getItem` calls with a module-level `let cachedToken: string | null = null`; `storeSessionToken(t)` sets `cachedToken`, `readSessionToken()` returns it, `clearSessionToken()` nulls it, and the load path at `:61-69` no longer restores anything from storage. Delete the storage key constant. Keep every exported name so the call sites do not change.
- **The test:** `src/lib/auth/session-token-client.test.ts`, name `"never writes the token to storage"`: spy on `Storage.prototype.setItem`, call `storeSessionToken('x')`, assert the spy was not called and that `readSessionToken()` still returns `'x'` in the same page life; second case asserts a fresh module (simulating a reload) returns `null`.
- **Do not touch:** `session-token.ts` (the signing), the middleware's bearer path at `src/middleware.ts:76-80`, or the cookie resolution order in `session.ts:172-179`.
- **Needs:** code only.
- **Risk:** this changes behaviour for the iframe case: a reload now needs the cookie, and if the browser refuses it the person signs in again. That trade is his to accept, so the PR description must state it in one line before it is opened, and the row does not proceed past the commit until he has seen it.
- **Depends on:** SEC-H1 (the script-src half is what makes an in-memory token meaningfully safer).

## AUTH-3: no RLS anywhere **[STOP: schema]**

- **Where:** `prisma/schema.prisma` (no policies), `src/lib/db.ts` (connects as owner).
- **The change:** SQL only, written into `docs/schema-proposal.md` and shown before it is applied: for every table in the `public` schema, `ALTER TABLE "<Table>" ENABLE ROW LEVEL SECURITY;` with no policies, so the default is deny for every role except the owner. Then a verification role for tests: `CREATE ROLE va_anon NOLOGIN; GRANT USAGE ON SCHEMA public TO va_anon;` and no table grants. Do not add policies: the app connects as owner and Prisma bypasses RLS, which is the point.
- **The test:** `tests/db/rls-deny.test.ts` (needs B0-1), name `"a non-owner role can read nothing"`: `SET ROLE va_anon; SELECT count(*) FROM "User";` and assert it fails with a permission error or returns 0; and `"the owner still reads its own rows"` asserting the app's own connection is unaffected.
- **Do not touch:** the Prisma connection user, any table's columns, or the grants the app relies on.
- **Needs:** the CI Postgres, plus his approval of the SQL (schema change).
- **Risk:** enabling RLS on a table the anon key is expected to read would break a client path. The check: grep the client bundle for a supabase host or anon key before applying; the auth lane already found none.
- **Depends on:** B0-1, DATA-3 (the migration path this SQL ships through).

## AUTH-5: deleting an account leaves the Pi identity behind in the audit tables

- **Status at 71d80af:** fixed on main. PR #49 merged as `71d80af` (head `b27e382`), so the change is on main and this row is verification only: its test is what keeps it fixed.

- **Where:** `src/app/api/user/route.ts:189` (the delete), `prisma/schema.prisma:543,571` (`onDelete: SetNull`), the writer at `src/app/api/auth/pi/verify/route.ts:196-226`. **The fix exists in open PR #49.**
- **The change:** if PR #49 has merged when this row is reached, no code change: this row is the test only. If it has not merged, do not touch that branch and do not duplicate it: stop the row, say so in the report, and continue with the next row.
- **The test:** `tests/db/delete-redaction.test.ts`, name `"deleting an account scrubs the Pi identity from the audit rows"`: seed a user with a SecurityLog and an AuditLog row whose metadata holds a uid and username, call the DELETE handler with a fresh token, assert both rows remain (SetNull) with `userId` null and `metadata` `{}`, and that no row anywhere in the database contains the uid string.
- **Do not touch:** PR #49, its branch, or its commits.
- **Needs:** the CI Postgres.
- **Risk:** a test that passes because the rows were deleted rather than redacted. The check: the test asserts the row count is unchanged.
- **Depends on:** PR #49 merging (his action), B0-1.

## AUTH-6: account deletion needs no fresh authentication, and cascade-deletes real bookings **[REWRITTEN]**

- **Where:** `src/app/api/user/route.ts:150-191`, `deleteSchema` at `:48`, the payment-trail guard at `:170-187`.
- **The change:** two guards before the delete. (1) Freshness, computed from what the session already carries: the session exposes `expires`, and the token lifetime is the exported `SESSION_TTL_MS` (12h, `src/lib/auth/session-token.ts:45`). So `const issuedAt = new Date(session.expires).getTime() - SESSION_TTL_MS;` and `if (Date.now() - issuedAt > 300_000) return NextResponse.json({ error: 'Sign in again to delete your account', reauth: true }, { status: 401 });`. No new claim, no schema change. (2) Live obligations: `const live = await prisma.booking.count({ where: { userId: session.user.id, status: { in: ['confirmed', 'refund_requested'] } } });` and if it is non-zero, return 409 with a message naming the booking count. The settings page handles `reauth: true` by sending the person to `/[locale]/auth/signin?callbackUrl=/settings`.
- **The test:** `src/app/api/user/delete-reauth.test.ts`, name `"refuses a stale session and an account with a live booking"`: token with `iat` ten minutes old → 401 with `reauth: true`; fresh token but a confirmed booking → 409; fresh token and no bookings → 200 and the row gone. Fails on main on all three counts.
- **Do not touch:** the `{"confirm":"DELETE"}` requirement (keep it, add to it), the payment-trail guard, or the cascade in the schema.
- **Needs:** code only; the delete is mocked (never a real account).
- **Risk:** locking a person out of deleting their own account. The check: the re-auth path is a sign-in, not a support ticket, and the test asserts the 401 carries the flag the UI acts on.
- **Depends on:** nothing.

## AUTH-8: a previous account's token can sign the next person in on a shared browser

- **Where:** `src/app/[locale]/auth/signin/page.tsx:209-216` (`forgetSessionToken`, memory only), `session-token-client.ts:61-69` (the reload).
- **The change:** AUTH-2 removes the storage, so after it there is no stored copy to survive a reload and this row has no code left to write. The row is therefore the proof, not a change: run the browser case and record it.
- **The test:** `tests/e2e/auth-shared-browser.test.ts`, name `"a token from one account is never used for the next"`: seed two users, sign in as A in the harness, assert a session, then sign in as B and assert the session `sub` is B's and that no request carries A's token (intercept `Authorization` headers and assert none matches A's). Needs B0-2 and B0-1.
- **Do not touch:** the sign-in page's flow.
- **Needs:** browser, seeded database.
- **Risk:** if AUTH-2 is reverted later, this test is the alarm. The check is the header assertion above.
- **Depends on:** AUTH-2, B0-1, B0-2.

## AUTH-9: the public review list hands out reviewer user ids

- **Where:** `src/app/api/reviews/route.ts:151-153`. **Same code as SEC-L4.**
- **The change:** none of its own; SEC-L4 applies it. This row confirms it and runs the same test with the auth lens: assert the response carries nothing that maps a review to an account.
- **The test:** the SEC-L4 test, plus `tests/e2e/reviews-anonymous.test.ts` (needs B0-2) asserting an anonymous `/en/hotels/<id>` page's network responses contain no `user.id`.
- **Do not touch:** the route in this row.
- **Needs:** the browser harness for the second case.
- **Risk:** double application. The check: `grep -n "id: true" src/app/api/reviews/route.ts` returns nothing.
- **Depends on:** SEC-L4, B0-2.

## AUTH-10: a dead column that would hold a live Pi access token **[STOP: schema]**

- **Where:** `prisma/schema.prisma:31` (`piAccessToken String?`), no reader or writer anywhere.
- **The change:** delete the field from the schema, and add to `docs/schema-proposal.md`: `ALTER TABLE "User" DROP COLUMN "piAccessToken";`. Show it and wait before running it anywhere.
- **The test:** `tests/db/user-columns.test.ts` (needs B0-1), name `"the user table has no piAccessToken column"`: query `information_schema.columns` for `User`/`piAccessToken` and assert zero rows; plus `npx prisma validate` in the same run.
- **Do not touch:** any other column on `User`, and do not add a migration that drops data anywhere else.
- **Needs:** his approval of the SQL, and the CI Postgres.
- **Risk:** a production row may hold a token whose removal someone depended on. The check: `grep -rn piAccessToken src/ prisma/` returns only the schema line before the change, and nothing after.
- **Depends on:** DATA-3 (a migrations directory to ship it through), B0-1.

---

# Batch 9: Pi lane A (PR-9: PI-2, PI-3, PI-4, PI-5, PI-6, PI-8)

## PI-2: the catalogue is closed, so the app cannot be "fully functional" for Pi's listing **[REWRITTEN]**

- **Where:** `src/middleware.ts:143-164` (`CATALOG_OPEN !== 'true'`), `src/features.ts:10` (only `hotel`), the `payments` scope requested at `src/components/providers/pi-provider.tsx:624,643`.
- **The change:** stop asking for the `payments` scope while the catalogue is closed. Whether Va opens the catalogue or lists as a trip planner is his decision and is not this row's to make. In `pi-provider.tsx`, change the default `scopes` argument to `['username']`, and in `authenticate`, compute `const scopes = catalogueOpen ? ['username', 'payments'] : ['username']` where `catalogueOpen` comes from the existing public flag the home page already reads (`GET /api/hotels` response field `hotelCatalogueOpen`), falling back to `['username']` when it is not yet known. Do the same at `auth/signin/page.tsx:125`, `wallet/page.tsx:36` and `PaymentFlow.tsx:73`.
- **The test:** `src/components/providers/pi-provider.scopes.test.tsx`, name `"asks for username only while the catalogue is closed, and adds payments when it opens"`: mock the catalogue fetch to return false, assert `Pi.authenticate` received `['username']`; then true, assert `['username','payments']`.
- **Do not touch:** the `wallet_address` removal (that is PI-3), the payment routes, or the middleware gate.
- **Needs:** code only.
- **Risk:** a payment flow that runs without the `payments` scope fails at create time with a Pi error. The check: `PaymentFlow` only mounts from a page the gate already blocks, and the test asserts the scope list matches the flag.
- **Depends on:** PI-3 (both edit the same call sites).

## PI-3: sign-in asks for consent the app never uses

- **Where:** `src/components/providers/pi-provider.tsx:624,643`, `src/app/[locale]/auth/signin/page.tsx:125`, `src/app/[locale]/wallet/page.tsx:36`, `src/components/PaymentFlow.tsx:73`; the wallet address is never read (`settings/page.tsx:121` labels the Pi uid as the wallet address).
- **The change:** remove `wallet_address` from every scope list and from the `validScopes` array at `pi-provider.tsx:643`. In `settings/page.tsx:121`, change the label to `Pi uid` in English and its Arabic equivalent, since that is what the value is.
- **The test:** `src/components/providers/pi-provider.scopes.test.tsx` (same file as PI-2), name `"never asks for the wallet address"`: assert no call to `Pi.authenticate` contains `wallet_address`, across all four call sites, by rendering each surface.
- **Do not touch:** the `username` scope, the payment identifier handling, or the settings page layout.
- **Needs:** code only.
- **Risk:** something may read a wallet address through the Pi user object. The check: `grep -rn wallet_address src/` returns nothing after the change, and `piWalletId` (the A2U target) comes from the database, not the scope.
- **Depends on:** nothing.

## PI-4: `public/pi-app.json` is not a Pi artifact and is served identically from both networks **[REWRITTEN]**

- **Where:** `public/pi-app.json` (whole file), mentioned only in a comment at `src/app/api/webhooks/pi/route.ts:14`.
- **The change:** delete the file. Do not replace it with a route handler.
- **The test:** `tests/pi-app-manifest.test.ts`, name `"no static pi-app.json is served"`: assert `public/pi-app.json` does not exist, and that a GET to `/pi-app.json` returns 404.
- **Do not touch:** `public/manifest.json`, the validation key files, or the webhook route.
- **Needs:** code only.
- **Risk:** a reviewer may be checking that URL. The check: the Pi portal is the listing source; if he confirms a portal field expects it, stop the row and report rather than deleting.
- **Depends on:** nothing.

## PI-5: `/api/webhooks/pi` can never legitimately run

- **Where:** `public/pi-app.json:20` (`paymentWebhookUrl` empty, deleted by PI-4), `src/app/api/webhooks/pi/route.ts` (HMAC scheme), `src/lib/config/validate-env.ts:49` (`PI_SECRET_KEY` required).
- **The change:** the code change that is safe without Pi's answer: keep the route (PAY-8 and DATA-16 fix it and it is the only path that can settle a payment when the browser closes early), and stop the *requirement*: in `validate-env.ts`, move `PI_SECRET_KEY` from the required list to a conditional, `if (process.env.PI_WEBHOOK_ENABLED === 'true' && !process.env.PI_SECRET_KEY) errors.push(...)`. Add the new variable to `.env.example` with the default `false` and one line saying the webhook is off unless Pi confirms it exists.
- **The test:** `src/lib/config/validate-env.test.ts`, name `"a mainnet boot does not require a webhook secret"`: with `APP_ENV=production` and no `PI_SECRET_KEY`, assert no error; with `PI_WEBHOOK_ENABLED=true` and no secret, assert the error names `PI_SECRET_KEY`.
- **Do not touch:** the HMAC verification, the route's auth, or `PI_API_KEY`.
- **Needs:** code only. **His question stands**: whether Pi exposes a payment webhook at all. The row does not depend on the answer.
- **Risk:** turning the webhook off in production would lose the settlement path for a closed browser. The check: the route stays mounted and answers 400 without a signature, exactly as today; only the boot requirement changes.
- **Depends on:** PI-4.

## PI-6: the testnet host is the silent fallback for canonical URLs

- **Where:** `src/app/sitemap.ts:12`, `src/app/robots.ts:5`, `src/app/[locale]/layout.tsx:98`.
- **The change:** in all three, replace the hardcoded fallback with the request host where one is available and an explicit error where it is not. Concretely: add `src/lib/seo/base-url.ts` exporting `baseUrlFrom(headers: Headers): string` that returns `process.env.NEXTAUTH_URL` when set, else `https://${headers.get('host')}` when the host is present and not `localhost`, else throws. Wire `sitemap.ts` and `robots.ts` to accept the header-derived value (both already run per request) and `layout.tsx:98` to pass `headers()` into it. No `va-pied` string survives.
- **The test:** `src/lib/seo/base-url.test.ts`, name `"never falls back to the testnet host"`: with no env and `host: va-mainnet.vercel.app`, assert the result is the mainnet URL; with no env and no host, assert it throws; assert a read of the three files contains no `va-pied`. Plus a `sitemap` test asserting every URL starts with the derived base.
- **Do not touch:** the sitemap's URL list, `robots.ts`'s rules, or the layout's metadata keys.
- **Needs:** code only.
- **Risk:** throwing on a missing host could 500 a page. The check: the throw only happens when both the env and the header are absent, which is a build-time case, and the layout test asserts a normal request never throws.
- **Depends on:** nothing. The environment half (setting `APP_ENV=production` on the mainnet project) is his, not the executor's.

## PI-8: the Docker/Railway path cannot be configured for Pi

- **Where:** `Dockerfile:8-19`, `docker-compose.yml`, `next.config.mjs:32-43` (rates baked at build).
- **The change:** in the `builder` stage, add `ARG NEXT_PUBLIC_PI_APP_ID`, `ARG NEXT_PUBLIC_PI_NETWORK`, `ARG NEXT_PUBLIC_PI_RATES`, and `ENV` each one before `npm run build`; in `docker-compose.yml`, pass them under `build.args`. Where `next.config.mjs:32-43` bakes `NEXT_PUBLIC_PI_RATES`, keep it but read it from the build arg with the current default.
- **The test:** `tests/dockerfile-build-args.test.ts`, name `"every NEXT_PUBLIC value the build inlines is a build arg"`: read `Dockerfile`, collect the `NEXT_PUBLIC_*` names referenced in `next.config.mjs` and `src/`, assert each has an `ARG` in the builder stage; read `docker-compose.yml` and assert each arg is passed.
- **Do not touch:** the runtime stage, the `next start` command, or `railway.json`.
- **Needs:** code only; no image build in CI for this row.
- **Risk:** a missing arg at build time bakes `undefined` into the client. The check: the test above, plus `validate-env.ts` already failing a boot without the app id.
- **Depends on:** nothing.

# Batch 10: Pi lane B, and the two Pi findings only the deployment can settle (PR-10: PI-9, PI-10, PI-11, PI-12, PI-13, PI-1, PI-7)

## PI-9: a dead API call in the Pi provider that always 404s

- **Where:** `src/components/providers/pi-provider.tsx:919-925` (`getPaymentStatus`), the context type at `:118`, the export at `:997`.
- **The change:** delete the method, its type entry and its export. Nothing calls it; `PaymentFlow` reads status through the callback it already has.
- **The test:** `src/components/providers/pi-provider.surface.test.tsx`, name `"does not expose a payment status fetch that has no route"`: assert the context value has no `getPaymentStatus` key, and that a read of `src/app/api/payments/pi/` shows no `[id]` route (so nothing was added to satisfy it).
- **Do not touch:** `createPayment`, `approvePayment`, `completePayment`, or the SDK load binding.
- **Needs:** code only.
- **Risk:** a page outside `src/` (none) could use it. The check: `npx tsc --noEmit` after the deletion.
- **Depends on:** nothing.

## PI-10: the Pi SDK script is loaded in the body, not the head

- **Where:** `src/app/[locale]/layout.tsx:183` (`<Script src="https://sdk.minepi.com/pi-sdk.js" strategy="afterInteractive" />` inside `<body>`), the fallback at `pi-provider.tsx:397-536`.
- **The change:** move the `Script` element into the `<head>` block of the same layout and change the strategy to `beforeInteractive`. Keep the 25 second fallback untouched: it is what makes a slow CDN survivable.
- **The test:** `src/app/[locale]/layout.script.test.tsx`, name `"loads the Pi SDK from the head before interaction"`: render the layout with mocked children, assert the script element's parent is the head and that its strategy is `beforeInteractive` (assert on the rendered tree, not on source text).
- **Do not touch:** the provider's load binding or the fallback timer.
- **Needs:** code only.
- **Risk:** `beforeInteractive` delays first paint on a slow Pi CDN. The check: the B0-2 harness records the time to first heading on `/en` before and after; if it grows by more than 300ms the row stops and reports.
- **Depends on:** B0-2 (for that measurement).

## PI-11: two environment variables that do nothing

- **Where:** `src/types/env.d.ts:37,40`, `.env.example:53-54,198`, `src/lib/config/validate-env.ts:49`, `src/lib/pi-network/platform-api.ts:20` (hardcoded `https://api.minepi.com`).
- **The change:** two edits. (1) Wire the API base: in `platform-api.ts`, `const PI_API_BASE = process.env.NEXT_PUBLIC_PI_NETWORK_API_URL || 'https://api.minepi.com';` and use it wherever the hardcoded host appears. (2) `NEXT_PUBLIC_PI_APP_ID` is required by `validate-env.ts:49` and read by nothing: remove it from that required list and move its `.env.example` line into the optional section with a comment saying the SDK does not read it. Keep the type declaration.
- **The test:** `src/lib/pi-network/platform-api.base.test.ts`, name `"the Pi API host comes from the environment"`: set `NEXT_PUBLIC_PI_NETWORK_API_URL=https://api.example.test`, call a read-only helper with a mocked fetch, assert the requested URL starts with that host; and `src/lib/config/validate-env.test.ts` gains `"does not require an app id"` asserting no error when it is unset.
- **Do not touch:** `PI_API_KEY`, the HMAC helpers, or the sandbox flag.
- **Needs:** code only.
- **Risk:** pointing the base URL at a wrong host in production breaks every Pi call. The check: the default is the current literal, so an unset variable behaves exactly as today, asserted in the test's second case.
- **Depends on:** PI-5 (same file, `validate-env.ts`).

## PI-12: a dead component with invented prices

- **Where:** `src/components/sections/popular-destinations.tsx` (whole file), imported nowhere.
- **The change:** delete the file. The other dead sections (`features.tsx`, `how-it-works.tsx`, `pi-integration.tsx`) belong to FE-26 in the frontend batch and are not deleted here: this row is the one that carries fabricated prices, which is why it comes first.
- **The test:** `tests/dead-claims.test.ts`, name `"no component in the tree hardcodes a price for a destination"`: walk `src/**/*.tsx`, assert none contains a `π` literal inside an array of cities.
- **Do not touch:** any live section, or the home page.
- **Needs:** code only.
- **Risk:** a live import through a barrel file. The check: `npx tsc --noEmit` plus the test above.
- **Depends on:** nothing.

## PI-13: CI verifies code, not the deploy **[REWRITTEN]**

- **Where:** `.github/workflows/deploy.yml` (no fetch step), `src/app/sitemap.ts`.
- **The change:** add `scripts/smoke.mjs` taking `--base <url>` and checking four things: `GET /api/health` returns 200 with `status: "healthy"`; `GET /en/about` returns a `<title>` that is not the layout default (`Va Travel — Beyond Every Horizon`); every `<loc>` in `GET /sitemap.xml` is fetched and none answers 404; `GET /robots.txt` names that same sitemap host. Add a workflow job `smoke` that runs on `deployment_status` when `state == success` and on a daily schedule, with the base from a repository variable `SMOKE_BASE_URL`; when that variable is empty the job prints `smoke skipped: SMOKE_BASE_URL is not set` and exits 0, and when it is set the job fails on any failed check. Add `"smoke": "node scripts/smoke.mjs"` to scripts.
- **The test:** `tests/smoke-script.test.ts`, name `"the smoke script fails on a stale title and a dead sitemap URL"`: run the script against a local `http` server serving a fixture with a stale title and a 404 sitemap URL, assert exit code 1; a correct fixture asserts exit 0.
- **Do not touch:** the build or test jobs, or Vercel's Git integration.
- **Needs:** network in CI only, and one repository variable that he sets. No credential: the smoke hits public URLs only.
- **Risk:** a red deploy gate for a transient CDN blip. The check: the script retries each check twice with a 5s gap before failing, asserted by the fixture test's retry case.
- **Depends on:** PI-6 (the canonical base), PI-4.

## PI-1: the deployed host serves a stale copy of itself (cannot verify from outside)

- **Where:** the deployed host `va-mainnet.vercel.app`; code side `src/app/sitemap.ts` (`force-dynamic`) and `next.config.mjs` headers.
- **The change:** the measurement first, then the fix it calls for. The measurement is PI-13's `scripts/smoke.mjs` run against the real host: it names exactly which URL is stale by comparing the title and the sitemap `lastModified`. The fix, written now so it can be applied the same day: add to `next.config.mjs` a headers rule for `/sitemap.xml` and `/robots.txt` with `Cache-Control: public, max-age=0, must-revalidate`, and for the locale HTML paths `s-maxage=60, stale-while-revalidate=300`.
- **The test:** the smoke script's assertions are the test. It cannot run inside the unit suite because it needs the deployed host. Local proxy for the header change: `tests/next-config-headers.test.ts` asserting the rule exists for those two paths.
- **Do not touch:** the sitemap's URL list or the ISR settings on the pages themselves.
- **Needs:** the deployed site. This is why the finding stays unverifiable from the repository alone: nothing in the code shows what the CDN is serving.
- **Risk:** a cache purge is an environment change, which he must do. The row stops after the header change and reports that the purge is his.
- **Depends on:** PI-13 (the smoke), which depends on PI-6.

## PI-7: the host to `pi_url` mapping (cannot verify from outside, half convertible)

- **Where:** `src/middleware.ts:94-104` (the `VALIDATION_KEYS` lookup), `public/validation-key.txt`, `src/app/api/health/route.ts:49` and `src/lib/security/deployment.ts:46` (`HOST_NETWORK` duplicated), `src/lib/security/csp.ts` (frame list).
- **The change:** the half that is a code fact, written now: one exported function for the network decision, `src/lib/pi-network/host-network.ts` exporting `networkForHost(host: string): 'mainnet' | 'testnet' | null` built from env maps (`PI_MAINNET_HOSTS`, `PI_TESTNET_HOSTS`, comma separated), used by the middleware, the health route and `deployment.ts` instead of the two copies. A `*.pinet.com` host resolves to `PI_DEFAULT_NETWORK`. The half that needs the deployment, and stays unverifiable: which host Pi actually serves after domain verification.
- **The test:** `src/lib/pi-network/host-network.test.ts`, name `"one decision for every host, including a pinet.com host"`: assert the three call sites import the same function, that a `foo.pinet.com` host resolves to the default network, and that an unknown host returns `null` rather than guessing. Plus a CSP test asserting the frame list still contains `https://*.pinet.com`.
- **Do not touch:** the validation key files themselves, or the dev-route gate at `deployment.ts:74-80`.
- **Needs:** code only for the half above; the mapping needs the real `*.pinet.com` host, which is his to observe.
- **Risk:** defaulting a pinet.com host to the wrong network would serve a mainnet app with a testnet key. The check: the default comes from an explicit env var, and the health route reports the resolved network so a wrong default is visible in one request.
- **Depends on:** PI-6 (the same host-resolution work).

---

# Batch 11: frontend A (PR-11: FE-7, FE-14, FE-18, FE-22, FE-23, FE-24, FE-25)

## FE-7: the home page says the catalogue is closed before it has asked **[REWRITTEN]**

- **Where:** `src/app/[locale]/page.tsx:79` and the render at `:324-329`, the failure line at `:373`.
- **The change:** the status line is already correct at `71d80af`: `{!data ? null : !data.hotelCatalogueOpen ? …}` at `:320`, with the skeleton at `:326` and the failure line at `:313`. The remaining defect is the hero subtitle, which states it unconditionally: in `SEARCH_WORDS` at `:78-81`, change `en.sub` to `'Explore destinations and plan with Logy.'` and `ar.sub` to `'استكشف الوجهات وخطط مع Logy.'`. Do not touch `:320` or `:326`. The other locale entries in that map are FE-25's row and are deleted there.
- **The test:** `src/app/[locale]/home-closed-claim.test.tsx`, name `"never claims the catalogue is closed before the answer arrives"`: render with a fetch that never resolves and assert no text matches `/not open yet/i` anywhere; resolve with `hotelCatalogueOpen: true` and assert still absent; resolve with `false` and assert the status line is present exactly once; reject and assert the error line is present and the closed line is not. The first case fails on `71d80af` because of the hero subtitle.
- **Do not touch:** the hero copy above it, the skeleton component, or the error message text.
- **Needs:** code only.
- **Risk:** a flash of skeleton where the line used to be. The check is the first case above.
- **Depends on:** nothing.

## FE-14: search updates the URL behind the router's back, and city links are not encoded **[REWRITTEN]**

- **Where:** `src/app/[locale]/search/page.tsx:192` (`window.history.pushState`), the unencoded links at `:119`, `src/app/[locale]/cities/page.tsx:88`, `src/app/[locale]/hotels/[id]/page.tsx:365`.
- **The change:** add `useRouter` to the existing import at `:4` (today it reads `import { useSearchParams, useParams } from 'next/navigation'`), call `const router = useRouter()` beside the other hooks, and replace the `pushState` call with `router.replace(`/${locale}/search?q=${encodeURIComponent(q)}`, { scroll: false })`. Wrap every `city.name` that goes into a query string in `encodeURIComponent`, at the three sites named.
- **The test:** `src/app/[locale]/search/router-sync.test.tsx`, name `"a search updates through the router so Back and reload agree"`: type a query, assert `router.replace` was called with the encoded URL and that `pushState` was not called; and `tests/city-links.test.ts` asserting a city named `A&B` produces `?city=A%26B` at all three sites.
- **Do not touch:** the results fetch or the debounce.
- **Needs:** code only.
- **Risk:** `router.replace` re-renders the server component and could double-fetch. The check: the existing double-fetch guard is what the second case asserts, counting fetch calls per keystroke.
- **Depends on:** nothing.

## FE-18: the booking page can render a blank screen

- **Where:** `src/app/[locale]/booking/page.tsx:206` (`if (!booking || !hotel) { return null; }`), the error card at `:191-204`.
- **The change:** replace the `return null` with the same error card used at `:191-204`, with a heading that says the booking could not be loaded and a link back to `/[locale]/bookings`.
- **The test:** `src/app/[locale]/booking/blank-guard.test.tsx`, name `"renders an error card instead of nothing when the booking is missing"`: render with `booking: null`; assert the error heading and the link are present, and that the container is not empty.
- **Do not touch:** the payment flow, the totals, or the loading state.
- **Needs:** code only.
- **Risk:** none beyond the copy; the check is the assertion that no path renders an empty container.
- **Depends on:** nothing.

## FE-22: `/dev/a2u-test` is shipped

- **Where:** `src/app/[locale]/dev/a2u-test/page.tsx` (whole file), the 404 gate at `src/middleware.ts:87-89`.
- **The change:** delete the page and its directory. The API route it calls stays (it is testnet-gated by `deployment.ts:74-80`), but the UI goes.
- **The test:** `tests/dev-page-absent.test.ts`, name `"the A2U test page is not in the build"`: assert the path `src/app/[locale]/dev/a2u-test/page.tsx` does not exist, and that a build manifest read (or a route list from `next build` output) contains no `/dev/` route.
- **Do not touch:** `src/app/api/dev/a2u-test/route.ts` or its gate.
- **Needs:** code only.
- **Risk:** someone uses the page on testnet to exercise A2U. The check: the API route is still callable with the gate, which the row asserts.
- **Depends on:** nothing.

## FE-23: three footer links lead nowhere useful **[REWRITTEN]**

- **Where:** `src/components/layout/footer.tsx:11` (the links), `src/app/[locale]/blog/page.tsx:26-27` ("Coming Soon"), the careers and press pages.
- ****The change:** remove the three entries from the footer's link list at `src/components/layout/footer.tsx:11` and leave the three pages in place, so the URLs still resolve and the footer stops promising them. Nothing else in the footer changes.
- **The test:** `src/components/layout/footer.links.test.tsx`, name `"the footer only links to pages that exist"`: render the footer, collect every `href`, and for each assert the corresponding `page.tsx` exists under `src/app/[locale]/`.
- **Do not touch:** the legal links (privacy, terms, cookies, trust, help) or the footer's layout.
- **Needs:** code only.
- **Risk:** a Pi reviewer expecting a blog link. The check: the pages still resolve, so a link added later needs no new work.
- **Depends on:** nothing.

## FE-24: an empty translation key

- **Where:** `src/lib/i18n/locales/ar.ts:289` (`heading3: ''`), `en.ts:292` (`'You'`).
- **The change:** set `heading3` in `ar.ts` to `'أنت'`. If the key is genuinely unused, delete it from both files instead; the row prescribes filling it, because deleting is a wider change than the finding.
- **The test:** `src/lib/i18n/locales.test.ts`, name `"no locale has an empty string where another has text"`: walk both locale objects, assert every key with a non-empty `en` value has a non-empty `ar` value.
- **Do not touch:** any other key, or the translations module's shape.
- **Needs:** code only.
- **Risk:** none; the check is the walk above, which fails on any future empty pair.
- **Depends on:** FE-25 (same module).

## FE-25: dead i18n imports and unreferenced groups

- **Where:** `src/lib/i18n/translations.ts:7-12` (fr, es, de, zh, ja, ru), the unused groups named in the lane report.
- **The change:** delete the six imports and their entries from the locale map, so only `en` and `ar` remain. Delete the groups with zero call sites: `hero`, `features`, `destinations`, `howItWorks`, `piIntegration`, `phase2`, `common`, `pages.hotels`, `pages.attractions`, `pages.restaurants`, `pages.about`, `footer.newsletter`. Do not touch `booking`'s or `ai`'s own maps (they live in the page files).
- **The test:** `src/lib/i18n/translations.surface.test.ts`, name `"only the routed locales are bundled"`: assert the exported locale keys are exactly `['en','ar']`; and `tests/i18n-unused.test.ts` walking `src/**` asserting every exported group name appears in at least one `t(locale).<group>` access.
- **Do not touch:** `middleware.ts`'s `RETIRED_LOCALES`, or any string a page currently reads.
- **Needs:** code only.
- **Risk:** deleting a group that is read through a computed key. The check: the second test walks for the group name as a string, not only as `t(...)`, so a computed access keeps it.
- **Depends on:** nothing.

---

# Batch 12: frontend B, dead weight and Arabic type (PR-12: FE-26, FE-27, FE-28, FE-29, FE-31, FE-32)

## FE-26: dead components still in the tree, carrying claims the app removed **[REWRITTEN]**

- **Where:** `src/components/Header.tsx` and `Header.module.css`, `src/components/BottomNav.tsx` and `BottomNav.module.css`, `src/components/sections/{features,how-it-works,pi-integration}.tsx`.
- **The change:** delete the four named components and their CSS. Leave the shadcn primitives alone: they are a library, not dead claims, and removing them is churn with a build risk. Delete only what carries a claim the app no longer makes: `how-it-works.tsx` ("24/7 human concierge"), `pi-integration.tsx` ("47 million users", "0% hidden fees").
- **The test:** `tests/dead-components.test.ts`, name `"no unreferenced component carries a removed claim"`: for each deleted file assert it does not exist; walk the remaining `src/**/*.tsx` and assert none contains `47 million`, `24/7 human concierge` or `0% hidden fees`.
- **Do not touch:** `src/components/layout/navbar.tsx` (the live header), the shadcn primitives, or any test that renders a live page.
- **Needs:** code only.
- **Risk:** an import path that resolves to a deleted file. The check: `npx tsc --noEmit` and `npm run build`.
- **Depends on:** FE-22, PI-12 (same deletion pass, earlier in the order).

## FE-27: `font-weight: 900` on Arabic headings

- **Where:** `src/app/[locale]/profile/page.module.css:5`, `src/app/[locale]/favorites/page.module.css:5`.
- **The change:** change `font-weight: 900` to `font-weight: 600` in both rules. Cairo ships 300 to 600; `globals.css:203-219` states 700 and above is forbidden for Arabic.
- **The test:** `tests/arabic-type.test.ts`, name `"no Arabic rule asks for a weight Cairo does not ship"`: walk every `*.css` and `*.module.css`, find rules whose selector contains `:lang(ar)` or `[dir="rtl"]`, and assert no `font-weight` above 600.
- **Do not touch:** the `font-family: var(--font-ar)` declaration in either rule, or `globals.css`.
- **Needs:** code only.
- **Risk:** the heading looks lighter. The check is the rendered comparison in B0-2 on `/ar/favorites`, which the executor attaches to the item report.
- **Depends on:** B0-2 (for the visual check).

## FE-28: mixed numeral systems in the Arabic plan copy

- **Where:** `src/components/plan/words.ts:228` (`'٩٠٠'`), `:247` (`'نحو ٢٠ ثانية'`), `:258`, `:260` (`'بنيت ٥ خطط'`).
- **The change:** replace every Arabic-Indic digit in that file with its Latin equivalent (`900`, `20`, `5`), because every number the app formats at runtime uses Latin digits (`intlLocale()` pins `-u-nu-latn`). Do not touch the prose around them.
- **The test:** `tests/arabic-digits.test.ts`, name `"Arabic copy uses the same digits as the formatter"`: read `words.ts`, assert no character in the range `\u0660-\u0669` or `\u06F0-\u06F9` appears.
- **Do not touch:** any other Arabic string outside that file, or `formatters.ts`.
- **Needs:** code only.
- **Risk:** a numeral inside a word that should stay Arabic-Indic (none here). The check is the character scan.
- **Depends on:** nothing.

## FE-29: undefined utility classes on the hotels list **[REWRITTEN]**

- **Where:** `src/app/[locale]/hotels/page.tsx:133` (`text-h1`), `:171,246,268,276,299` (`text-small muted`); neither class exists in `globals.css`, `vg.css` or `responsive.css`.
- **The change:** replace `text-h1` with the `styles.pageTitle` class already applied beside it (drop the undefined one), and add the two classes they expect to `src/app/globals.css`, next to the other utility rules: `.text-small { font-size: .875rem; }` and `.muted { color: var(--vg-text-2); }`. Do not rename the five call sites.
- **The test:** `tests/utility-classes.test.ts`, name `"every class used in JSX is defined somewhere"`: collect `className` string literals from `src/**/*.tsx`, and assert each token is either a Tailwind utility the config produces, a `styles.*` reference, or a class defined in one of the three global stylesheets. Fails on main for these two.
- **Do not touch:** the hotels page layout or the `pageTitle` rule.
- **Needs:** code only.
- **Risk:** the scan will surface other undefined classes. The row fixes the two named here; anything else the scan finds is reported, not fixed in this PR.
- **Depends on:** nothing.

## FE-31: Arabic labelled with the Saudi flag

- **Where:** `src/components/layout/navbar.tsx:18-19`.
- **The change:** drop the flags entirely and show the language names only (`العربية`, `English`), which is what the two `<div onClick>` options already render as text. Removing the emoji removes the nationality implication and needs no replacement asset.
- **The test:** `src/components/layout/navbar.flags.test.tsx`, name `"the language switcher names languages, not countries"`: render, assert no regional-indicator characters (`\u{1F1E6}-\u{1F1FF}`) in the switcher, and that both language names are present.
- **Do not touch:** the switcher's behaviour (FE-11 makes it a real control).
- **Needs:** code only.
- **Risk:** a visual change in the header. The check is the B0-2 screenshot on `/ar`.
- **Depends on:** B0-2 (screenshot).

## FE-32: `?safeb=` persists with no visible reset, and the lightbox uses physical sides

- **Where:** `src/components/layout/SafeAreaFix.tsx:8-9,21-24`, `src/components/ui/ImageLightbox.tsx:44,58,80`.
- **The change:** two small ones. (1) In `SafeAreaFix`, honour `?safeb=reset` (and `?safeb=0`, already) by clearing the stored value and printing one console line naming what it cleared; keep the persistence otherwise. (2) In `ImageLightbox`, replace the physical `left`/`right` on the close, previous and next controls with `insetInlineStart` / `insetInlineEnd` so RTL mirrors them.
- **The test:** `src/components/layout/safe-area-reset.test.tsx`, name `"safeb=reset clears the stored value"`: seed localStorage, render with the query, assert the key is removed. And `src/components/ui/lightbox-rtl.test.tsx`, name `"the controls mirror in RTL"`: render with `dir="rtl"`, assert the computed inline-start property is used and no `left`/`right` style is set.
- **Do not touch:** the safe-area calculation itself, or the lightbox's image sizing.
- **Needs:** code only.
- **Risk:** none beyond the two behaviours; the checks are the two assertions.
- **Depends on:** nothing.

---

# Batch 13: frontend C, the payment and review surfaces (PR-13: FE-4, FE-9, FE-10, FE-11, FE-12, FE-15, FE-16, FE-17)

## FE-4: the checkout component is hardcoded English **[REWRITTEN, and it is already fixed]**

- **Where:** `src/app/components/PaymentFlow.tsx:68` (`const c = t(locale).paymentFlow`) and the copy itself in `src/lib/i18n/locales/detail.ts:139-190` (`paymentFlowEn`, `paymentFlowAr`), typed by `PaymentFlowCopy` at `src/lib/i18n/translations.ts:204-229`.
- **The change:** none. At `71d80af` every string in the component comes from `c`, and the copy exists in both languages for all 24 keys, including the five step labels. The re-audit called this inconclusive because the component had not been read to the end; read to the end, it is closed. The row is the proof, not a change: `rg -n "^\s*[A-Z][A-Za-z ,.!…'-]{4,}$" src/app/components/PaymentFlow.tsx` returns nothing, and the item report pastes that empty result.
- **The test:** `src/app/components/payment-flow.i18n.test.tsx`, name `"renders no English sentence on the Arabic checkout"`: render with `locale="ar"`, collect all visible text, and assert none of the strings from `paymentFlowEn` appears in it. Passes on `71d80af`; it exists so a future literal cannot creep back in, and the existing `payment-flow-copy.test.tsx` must keep passing unchanged.
- **Do not touch:** the payment calls, the amount formatting (that is FE-17), the error codes, or `detail.ts`. If the test fails, the row stops and reports the literal it found rather than translating it on the spot.
- **Needs:** code only.
- **Risk:** none: no file changes. The check is the empty grep above.
- **Depends on:** PAY-6 (the amount path it also touches).

## FE-9: status colours fail WCAG AA in light mode (was unverifiable)

- **Where:** `#C9A227` at `src/app/[locale]/bookings/page.tsx:98,100`, `wallet/page.tsx:154`, `dashboard/page.tsx:209`; `#ef4444` at `settings/page.tsx:475,573,601-602,609`, `bookings:248,300`, `dashboard:210`, `wallet:154`, `PaymentFlow.tsx:257-259`, `ReviewModal.tsx:105`, `AccountStates.tsx:113`, `booking/page.tsx:195`; `#10b981` at `dashboard:208`, `bookings:97`, `wallet:80`, `PaymentFlow.tsx:187,194,244`; `#ff7a7a` at `src/app/[locale]/ai/page.module.css:99`.
- **The change:** replace each literal with the token the design system already darkens for light mode: `var(--g)` for `#C9A227`, `var(--red)` for `#ef4444` and `#ff7a7a`, `var(--green)` for `#10b981`. No new colours.
- **The test:** `tests/e2e/contrast.test.ts` (needs B0-2), name `"status text meets AA in light mode"`: with `colorScheme: 'light'`, run `AxeBuilder.withTags(['wcag2aa'])` on `/en/bookings`, `/en/wallet`, `/en/dashboard`, `/en/settings`, `/ar/bookings`, assert zero `color-contrast` violations. Fails on main.
- **Do not touch:** `globals.css:114-119` (the token definitions) or the dark-mode values.
- **Needs:** the browser harness.
- **Risk:** a token that is too dark in dark mode. The check: the same axe run with `colorScheme: 'dark'`, added as the second case.
- **Depends on:** B0-2.

## FE-10: tap targets under 44x44 (was unverifiable)

- **Where:** `globals.css:290` (`.notif-btn` 36), `:341` (`.tgl` 40x22), `:573` (`.ai-send` 36), `:576` (`.mic-btn` 36), `:740` (`.cal-nb` 30), `:765` (`.sr-back` 33); `responsive.css:208` (header `.pill` min-height 36); `plan.module.css:77` (`.segBtn` 40); `bookings/page.tsx:57-58` (pagination 38x38); `ReviewModal.tsx:83` (star padding).
- **The change:** set `min-width: 44px; min-height: 44px` on each of those ten rules, and add `padding: .5rem` to the review stars. No layout change: every one is an icon or a control with room around it.
- **The test:** `tests/e2e/tap-targets.test.ts` (needs B0-2), name `"every interactive control is at least 44 by 44 at phone width"`: viewport 390x844, for the ten selectors assert `boundingBox()` width and height are both `>= 44`; run on `/en/bookings`, `/en/plan`, `/en/ai`, `/ar/search`. Fails on main.
- **Do not touch:** the components' spacing rules beyond the ten, or the header height.
- **Needs:** the browser harness.
- **Risk:** the header `.pill` growing pushes the layout. The check: the harness screenshot of the header before and after, attached to the item report.
- **Depends on:** B0-2.

## FE-11: custom controls are mouse-only or unnamed (was unverifiable) **[REWRITTEN]**

- **Where:** `src/components/layout/navbar.tsx:91-99,105,141-147`; `src/components/ui/ReviewModal.tsx:57-62,72-74,82-86`; `src/components/ui/ImageLightbox.tsx:42-47,56-62,80`; `src/app/[locale]/search/page.tsx:215-220`; `src/components/plan/PlanScreen.tsx:190`.
- **The change:** five edits. (1) In `navbar.tsx`, change the "mark all read" `<div onClick>` at `:105` to a `<button type="button">` and the two language options at `:141-147` to `<button role="option">` inside a `role="listbox"` wrapper; add `aria-controls` to the bell and an `onKeyDown` Escape handler on both panels. (2) In `ReviewModal.tsx`, add `role="dialog" aria-modal="true"`, an `onKeyDown` handler on the dialog that closes on `Escape` and, on `Tab`, moves focus from the last focusable child to the first and from the first to the last, `aria-label` on the close button, and the five star buttons inside a `role="radiogroup"` with each star `role="radio"` and `aria-label={c.starsTemplate.replace('{n}', String(n))}`, using the Appendix A string for `fe12.stars`. (3) In `ImageLightbox.tsx`, add `aria-label` to close, previous and next. (4) `search/page.tsx:215-220`: add `aria-label` to the input. (5) `PlanScreen.tsx:190`: add `aria-label` to the share-link input.
- **The test:** `tests/e2e/keyboard-and-names.test.ts` (needs B0-2), name `"every control is reachable by keyboard and has a name"`: `Tab` through `/en` and `/ar` and assert each focused element is a button, link, input or select; open the review modal and assert `Escape` closes it and focus returns to the trigger; run axe `aria-*` and `button-name` rules with zero violations. Fails on main.
- **Do not touch:** the visual design of the navbar, the review modal's submit logic, or the lightbox's image handling.
- **Needs:** the browser harness.
- **Risk:** a focus trap that traps the page. The check: the `Escape` assertion above, and a second case asserting focus leaves the modal.
- **Depends on:** B0-2, FE-31 (same navbar file).

## FE-12: English-only accessible names on Arabic pages (was unverifiable) **[REWRITTEN]**

- **Where:** `src/components/ui/Breadcrumb.tsx:19` (`aria-label="Breadcrumb"`) and `:23` (the visible `Home`); `src/components/ui/ImageLightbox.tsx:98` (`alt={`thumb ${i + 1}`}`). The hotel detail steppers (`hotels/[id]/page.tsx:109,111,115`), the favourites button (`:430`), the star rating (`:440`), the room-type group (`:493`), the reviews rating (`ReviewsSection.tsx:97`) and the review stars (`ReviewModal.tsx:92`) already read their labels from localized copy at `71d80af` and are not part of this row.
- **The change:** two files. In `src/lib/i18n/locales/detail.ts`, add `const navEn: NavCopy = { breadcrumb: 'Breadcrumb', home: 'Home' }` and `const navAr: NavCopy = { breadcrumb: 'مسار التنقل', home: 'الرئيسية' }`, with `export interface NavCopy { breadcrumb: string; home: string }` in `src/lib/i18n/translations.ts` beside the other copy interfaces, and wire both into `detailEn`/`detailAr` and the translations type the same way `paymentFlow` is wired. `Breadcrumb.tsx` takes a required `locale: string` prop, reads `const c = t(locale).nav`, and uses `c.breadcrumb` for the nav label and `c.home` for the visible word; its one caller in `hotels/[id]/page.tsx` passes the `locale` it already has. In `ImageLightbox.tsx:98` change the thumbnail `alt` to `alt=""` (it is decorative and its parent is a button that already has a label), leaving `:71` alone.
- **The test:** `tests/e2e/arabic-accessible-names.test.ts` (needs B0-2), name `"no Arabic page announces an English name"`: on `/ar/hotels/<seeded id>`, assert the breadcrumb nav's `aria-label` is `مسار التنقل`, that the visible word is `الرئيسية`, that no `img` has an `alt` starting with `thumb`, and that axe `accessible-name` reports no violation on the page. Fails on `71d80af` on the first three assertions.
- **Do not touch:** the visible copy (that was FE-3, already fixed) or the components' layout.
- **Needs:** the browser harness.
- **Risk:** a label change that breaks a test keyed on the English name. The check: `rg -n "Add to favorites" src/` after the change returns only the English branch.
- **Depends on:** B0-2, FE-4 (the same map pattern).

## FE-15: the review form's validation does not match the server (was inconclusive) **[REWRITTEN]**

- **Where:** `src/components/ui/ReviewModal.tsx:93,101-107`, the server rules at `src/lib/validation/schemas.ts:52-53`.
- **The change:** the copy is already localized (`reviewModalEn`/`reviewModalAr` in `detail.ts`, read as `c`), so this is three attribute and call-site edits, no translation. `maxLength={2000}` on the comment textarea; `minLength={3}` on the title input with `c.titleHint` added to both languages in `detail.ts` (`At least 3 characters` / `3 أحرف على الأقل`); and at `:47` replace `data.error || c.submitFailed` with `c.submitFailed`, so a raw server message is never printed. Client-side checks keep using the existing `c.selectRating` and `c.commentTooShort`.
- **The test:** `src/components/ui/review-modal-validation.test.tsx`, name `"the form enforces the same bounds as the schema"`: type a 2001-character comment and assert the value is truncated at 2000; submit a 2-character title and assert the hint appears and no fetch is made; make the server answer 400 with the body `{ error: 'Too small: expected string to have >=3 characters' }` and assert the rendered text is `c.submitFailed`, not that message. Fails on `71d80af` on all three.
- **Do not touch:** the rating widget (FE-11), the submit endpoint, or the schema.
- **Needs:** code only.
- **Risk:** a client bound that is stricter than the server rejects a valid review. The check: the bounds are read from the schema's own constants if they are exported; if they are not, the row adds the export rather than repeating the numbers.
- **Depends on:** FE-11 (same file).

## FE-16: the wallet says "Pi Browser required" while the SDK is still loading (was unverifiable)

- **Where:** `src/app/[locale]/wallet/page.tsx:42` (`if (!isAvailable)`), the correct pattern at `src/app/[locale]/auth/signin/page.tsx:59-64,323-324`.
- **The change:** read `sdkStatus` from `usePi()` and render a neutral `Connecting to Pi…` state while it is `initializing`; render the "Pi Browser required" copy only when the status is `unavailable`. Same wording pattern as the sign-in page, in both languages.
- **The test:** `tests/e2e/wallet-sdk-loading.test.ts` (needs B0-2), name `"the wallet does not claim Pi is missing while the SDK loads"`: stub the SDK route with a 3 second delay, open `/en/wallet`, assert the connecting text is present and the "required" text is absent during the delay, then that the required text appears when the stub fails.
- **Do not touch:** the balance display (PAY-12) or the sign-in page.
- **Needs:** the browser harness.
- **Risk:** a person on a real browser now sees "Connecting" forever if the SDK never loads. The check: the second case asserts the failure branch still shows the required copy.
- **Depends on:** B0-2.

## FE-17: the payment screen shows a developer diagnostic and an unformatted amount (was inconclusive) **[REWRITTEN]**

- **Where:** `src/app/components/PaymentFlow.tsx:242` (`SDK: {sdkStatus} · Pi: …`), `:173` (`π {booking.amount}` raw in the summary) and `:231` (the pay button's `{amount}`); the formatters at `src/lib/i18n/formatters.ts:207-215` and `hotels/[id]/page.tsx:84-90`.
- **The change:** read the file to its end first (`sed -n '1,320p' src/app/components/PaymentFlow.tsx`, with the tail pasted into the item report), then delete the SDK diagnostic block at `:242`, and at `:173` and `:231` format with `formatPiExact` instead of the raw value, so a 7-decimal charge renders as `π 1382.304` rather than `π 1382.3040000000001`.
- **The test:** `src/app/components/payment-flow-amount.test.tsx`, name `"shows the charge exactly and no diagnostic"`: render with `amount: 1382.3040000000001`, assert the text contains `1382.304` and not `0000000001`, and that no text matches `/SDK:/`. Fails on main.
- **Do not touch:** the payment calls or the success and failure states.
- **Needs:** code only.
- **Risk:** showing 7 decimals where 2 were expected is a visible change on the confirm button. The check: the item report includes the rendered before and after text.
- **Depends on:** PAY-6, FE-4 (same file).

---

# Batch 14: frontend D, layout measurements (PR-14: FE-19, FE-20, FE-21, FE-30)

## FE-19: every page header sits 4px under the fixed bar (was unverifiable)

- **Where:** the header height `--navH: 64px` at `globals.css:27` plus the inset at `responsive.css:25`; the flat `60px` padding at the 31 sites named in the lane report (`LegalDocument.tsx:49`, `about:18`, `blog:43`, `careers:51`, `cities:50`, `contact:25`, `cookies:25`, `dashboard:121,169`, `help:18`, `hotels/[id]:335,353`, `press:46`, `safety:17`, `search:203,327`, `settings:395`, `trust:17`, `wallet:43,57,86`, `booking:77,216`, `bookings:194`).
- **The change:** replace each `paddingTop: '60px'` (or the equivalent CSS `padding-top: 60px`) with `paddingTop: 'calc(var(--navH) + env(safe-area-inset-top, 0px))'`, so the page clears the bar by its real height everywhere.
- **The test:** `tests/e2e/header-clearance.test.ts` (needs B0-2), name `"no page starts under the fixed header"`: for each of the 12 routes, assert the first content element's `getBoundingClientRect().top` is `>= header.getBoundingClientRect().bottom`. Fails on main by 4px.
- **Do not touch:** the header's own height or the safe-area variables.
- **Needs:** the browser harness.
- **Risk:** a page that had its own extra padding now has too much. The check: the assertion is `>=`, so over-padding passes and under-padding fails, which is the direction that matters.
- **Depends on:** B0-2.

## FE-20: plan screens print raw ISO dates and bare counts (was inconclusive) **[REWRITTEN]**

- **Where:** `src/components/plan/PlanScreen.tsx:165`, `src/app/[locale]/plan/page.tsx:490`, `src/app/[locale]/plan/t/[token]/page.tsx:72`; the formatter that should be used at `src/lib/i18n/formatters.ts` (`formatDateRange`), and the correct example at `PlanView.tsx:30-38`.
- **The change:** the travellers count is already localized (`words.people(n)` at `src/components/plan/words.ts:173,280`, used at `PlanScreen.tsx:159`), so this row is the dates alone: replace each `{startDate} → {endDate}` at `PlanScreen.tsx:165`, `plan/page.tsx:490` and `plan/t/[token]/page.tsx:72` with `formatDateRange(startDate, endDate, locale)` from `src/lib/i18n/formatters.ts`, keeping whatever surrounds it. `plan/page.tsx:490`'s `· {travellers}` becomes `· {words.people(travellers)}` using the same map, since that page already imports it.
- **The test:** `src/components/plan/plan-dates.test.tsx`, name `"plan screens show formatted dates, not ISO strings"`: render `PlanScreen` with `startDate: '2027-01-05'`, assert the text contains no `\d{4}-\d{2}-\d{2}` and does contain a formatted month in both locales.
- **Do not touch:** `formatDay` in `PlanView.tsx`, the plan data shape, or the print styles.
- **Needs:** code only.
- **Risk:** a formatter that returns `ar-EG` digits; `formatDateRange` already pins the locale, asserted in the second case.
- **Depends on:** nothing.

## FE-21: RTL mirroring gaps (was unverifiable)

- **Where:** arrows at `Breadcrumb.tsx:28`, `bookings/page.tsx:76,90`, `dashboard/page.tsx:245`, `PlanScreen.tsx:133,137,165`, `plan/page.tsx:490`; physical sides at `dashboard:276,305`, `bookings:284`, `wallet:152`, `search:99`, `PaymentFlow.tsx:161`, `hotels/[id]:545`, `ImageLightbox.tsx:44,58`.
- **The change:** replace `textAlign: 'right'` with `'end'`, `marginLeft: 'auto'` with `marginInlineStart: 'auto'`, `marginLeft: '0.5rem'` with `marginInlineStart: '0.5rem'`, and add `style={{ transform: dir === 'rtl' ? 'scaleX(-1)' : undefined }}` to each of the seven arrow glyphs, using the same pattern `booking/page.tsx:222` already uses.
- **The test:** `tests/e2e/rtl-mirror.test.ts` (needs B0-2), name `"arrows and alignments mirror on Arabic pages"`: on `/ar/bookings`, `/ar/dashboard`, `/ar/search`, assert the pagination chevrons have a `scaleX(-1)` transform and that no element in the named set computes `text-align: right` with `direction: rtl`.
- **Do not touch:** the LTR rendering, or the icons' size.
- **Needs:** the browser harness.
- **Risk:** a double flip where a component already mirrors. The check: the assertion runs on `/ar` only, and the `/en` case asserts no transform.
- **Depends on:** B0-2, FE-32 (same lightbox file).

## FE-30: the home date fields have an invisible focus ring (was unverifiable)

- **Where:** `src/app/[locale]/page.tsx:237-238,248-249` (the real `<input type="date">` at `opacity: 0`), the `.sfield:focus-within` rule.
- **The change:** add a visible ring on the wrapper: `.sfield:focus-within { outline: 2px solid var(--g); outline-offset: 2px; }` in the stylesheet that already defines `.sfield`. No change to the input's opacity trick, which is what makes the native picker work.
- **The test:** `tests/e2e/date-field-focus.test.ts` (needs B0-2), name `"the date field shows a focus ring when tabbed to"`: `Tab` until the date field is focused, read the wrapper's computed `outline-width` and `outline-color`, assert `2px` and the token colour; take a screenshot of the focused field and attach it to the item report.
- **Do not touch:** the input's `opacity: 0` or the date picker behaviour.
- **Needs:** the browser harness, plus the attached screenshot.
- **Risk:** an outline that shifts layout. The check: `outline-offset` is used rather than a border, and the harness asserts the field's bounding box is unchanged.
- **Depends on:** B0-2.

---

---

# Rows rewritten after the order brief, and what was vague

Twenty-seven rows were rewritten so that nothing in them needs a decision from the executor. Each carries **[REWRITTEN]** in its heading.

| Row | What was vague, and what it now says |
|---|---|
| B0-2 | "allowed to fail on main until the first harness test is green" left the executor to decide when the job becomes required. It is required from the start, no `continue-on-error`. |
| PAY-5 | "call the existing cancellation email" did not name the function, and "a new first line in the body" left the signature open. Now: `sendBookingCancellation` at `notifications.ts:107` with a fourth optional `note?: string`, and the exact call. |
| PAY-6 | "the two display sites" was not a location. Now `booking/page.tsx:283` and the hotel detail formatter, with `PaymentFlow.tsx:173` and `:231` explicitly handed to FE-17. |
| PAY-7 | "pass the amount into PaymentFlow" invented a prop that is not needed. `booking.amount` already holds the displayed amount; the row now changes one line of the request body. |
| PAY-12 | "its Arabic equivalent" asked the executor to translate. Appendix A now supplies the string. |
| PAY-17 | "a nav entry in the profile menu" did not say where or how the admin check is read. Now the exact `menu` array, the exact `session?.user?.role` source, and the icon. |
| DATA-1 | the aggregate was written with invented field names (`itemId`, `roomCount`). It now mirrors `bookings/route.ts:290-303` exactly: `hotelId`, `roomType`, the date overlap, the three-branch `OR`, `_sum.rooms`, `hotelRoomTotal`. |
| DATA-3 | the row contradicted itself about who generates the baseline migration. The executor generates and commits the SQL; only `migrate resolve` is his, and the row reports it rather than running it. |
| DATA-16 | "use the lock, and note the unique index as the better fix" offered a choice. The lock is the change; the index is documented and not applied. |
| SEC-H1 | "keep the report-only header under a different name" was not a name. It is `Content-Security-Policy-Report-Only` with the identical policy value, plus `report-uri`. |
| SEC-L1 | "upgrade if a fix exists at that major" left the judgement to the executor. Now: `npm audit fix` without `--force`, commit what it resolves, document the rest, no major bumps. |
| SEC-M5 | "move to `z.email()` if zod reports it deprecated at build" was a conditional decision. No schema source changes at all; a deprecation is a warning. |
| PI-2 | "a decision row, applied either way" invited the executor to wait. The scope reduction is prescribed; the listing decision stays his and is out of scope. |
| PI-4 | "if he wants it kept, the alternative is a route handler" offered a branch. Deletion only. |
| PI-13 | the smoke job would fail on an unset variable. Now it prints a skip line and exits 0 when `SMOKE_BASE_URL` is empty. |
| AUTH-6 | "read the token's `iat`" was not available: the session carries `expires`, not `iat`. The issue time is now derived as `expires - SESSION_TTL_MS`, which is exact and needs no new claim. |
| FE-4 | "add a WORDS map" ignored that the component already localizes through `t(locale).paymentFlow`. The row now adds keys to that existing group, names the ones that already exist, and points at Appendix A for the Arabic. |
| FE-7 | the row prescribed a change that is already on main. The status line at `:320` is guarded; the real defect is the hero subtitle at `:78-81`, and the row now says so, with a test that fails for that reason. |
| FE-12 | the eight accessible names were listed in English only. Appendix A now supplies each Arabic string. |
| FE-14 | "using the existing `useRouter`" was wrong: the file does not import it. The row adds the import. |
| FE-15 | "map a server field error to a locale sentence" left the sentences and the mapping to the executor. Both sentences are in Appendix A, chosen by the error code. |
| FE-20 | the travellers string was half-specified. Appendix A has both. |
| FE-23 | "if he wants them kept, the alternative is…" offered a branch. The three footer entries are removed; the pages stay. |
| FE-26 | the row listed the shadcn primitives under Where and then said not to touch them. They are gone from the row. |
| FE-29 | "`text-sm` if it exists, otherwise add a rule" was a conditional. Two exact rules are added to `globals.css` with the existing token. |
| FE-11 | "a focus trap" did not say how. It is now an `onKeyDown` on the dialog that cycles `Tab` between the first and last focusable child, plus `Escape`, plus the star labels from Appendix A. |
| FE-17 | "delete the SDK line" and "format both amounts" cited stale line numbers. Now `:242`, `:173` and `:231`, verified at `71d80af`. |

A second pass over the same four frontend rows found more drift, and those corrections are in the rows themselves rather than in this table: **FE-4 is already fixed at `71d80af`** (the whole component reads localized copy, both languages, 24 keys), so its row is the proof and not a change; **FE-12** narrowed to the breadcrumb and one decorative `alt`, because the hotel steppers, favourites button, star rating, room-type group and review stars already read localized labels; **FE-15** narrowed to three attribute edits and one `data.error` removal, because the review-modal copy already exists in both languages; **FE-20** narrowed to the dates, because `words.people(n)` already handles the travellers count. Appendix A shrank from six groups of strings to five single keys as a result.

---

# Appendix A: the Arabic strings the rows require

Only three rows still need a string that is not already in the repo. Everything else in the payment, review and plan surfaces is already translated in `src/lib/i18n/locales/detail.ts` and `words.ts`, which is why FE-4, FE-12, FE-15 and FE-20 no longer carry translations.

**PAY-12, the settings balance row (`settings/page.tsx`).**

| English | Arabic |
|---|---|
| Cashback credit (not spendable yet) | رصيد استرداد نقدي (غير قابل للاستخدام بعد) |

**PI-3, the settings label for the Pi uid.**

| English | Arabic |
|---|---|
| Pi uid | معرّف Pi |

**PAY-17, the admin menu entry and page title.**

| English | Arabic |
|---|---|
| Admin refunds | استردادات الإدارة |

**FE-12, the new `nav` copy group in `detail.ts`.** These two are the only new copy keys in the whole document.

| Key | English | Arabic |
|---|---|---|
| breadcrumb | Breadcrumb | مسار التنقل |
| home | Home | الرئيسية |

**FE-15, one new key in the existing review-modal copy.**

| Key | English | Arabic |
|---|---|---|
| titleHint | At least 3 characters | 3 أحرف على الأقل |


# The PRs, in order

Fifteen PRs. One branch each, cut from `71d80af`, nothing pushed until he says "ارفع", nothing merged without "merge PR #N". Each PR is green in CI before the next starts, and the executor reports after every row as he described.

| # | Branch | Lane | Rows | Closes |
|---|---|---|---|---|
| 0 | `fix/t99-verify` | infra | B0-1, B0-2 | none (converts 13 of the 15 unverifiable findings into checkable ones) |
| 1 | `fix/t99-payments-plan` | payments | PLAN-1 | none (the written plan, docs only) |
| 2 | `fix/t99-payments-a` | payments | PAY-1 to PAY-6 | PAY-1, PAY-2, PAY-3, PAY-4, PAY-5, PAY-6 |
| 3 | `fix/t99-payments-b` | payments | PAY-7 to PAY-12 | PAY-7, PAY-8, PAY-9, PAY-10, PAY-11, PAY-12 |
| 4 | `fix/t99-payments-c` | payments | PAY-13 to PAY-17 | PAY-13, PAY-14, PAY-15, PAY-16, PAY-17 |
| 5 | `fix/t99-data-a` | data | DATA-1, DATA-2, DATA-3, DATA-4, DATA-5, DATA-6, DATA-15, DATA-16 | DATA-1, DATA-2, DATA-3, DATA-4, DATA-5, DATA-6, DATA-15, DATA-16 |
| 6 | `fix/t99-data-b` | data | DATA-8 to DATA-14 | DATA-8, DATA-9, DATA-10, DATA-11, DATA-12, DATA-13, DATA-14 |
| 7 | `fix/t99-security` | security | SEC-H1, SEC-M1, SEC-M4, SEC-M5, SEC-L1, SEC-L2, SEC-L4 | those seven |
| 8 | `fix/t99-auth` | auth | AUTH-2, AUTH-3, AUTH-5, AUTH-6, AUTH-8, AUTH-9, AUTH-10 | those seven; AUTH-5 is verification only, its fix having merged on main as PR #49 |
| 9 | `fix/t99-pi-a` | pi | PI-2, PI-3, PI-4, PI-5, PI-6, PI-8 | those six |
| 10 | `fix/t99-pi-b` | pi | PI-9, PI-10, PI-11, PI-12, PI-13, PI-1, PI-7 | PI-9 to PI-13; PI-1 and PI-7 are measured and stay open until the deployed host is checked |
| 11 | `fix/t99-frontend-a` | frontend | FE-7, FE-14, FE-18, FE-22, FE-23, FE-24, FE-25 | those seven |
| 12 | `fix/t99-frontend-b` | frontend | FE-26, FE-27, FE-28, FE-29, FE-31, FE-32 | those six |
| 13 | `fix/t99-frontend-c` | frontend | FE-4, FE-9, FE-10, FE-11, FE-12, FE-15, FE-16, FE-17 | FE-9, FE-10, FE-11, FE-12, FE-15, FE-16, FE-17; FE-4 is verification only, since it is already fixed |
| 14 | `fix/t99-frontend-d` | frontend | FE-19, FE-20, FE-21, FE-30 | those four |

Two orders inside a PR, because the dependency is inside it: **PR-2 applies PAY-4 before PAY-3** (PAY-3 needs the claim event PAY-4 writes), so its order is PAY-1, PAY-2, PAY-4, PAY-3, PAY-5, PAY-6; and **PR-7 applies SEC-L1 before SEC-M5** (the audit gate should exist before the zod bump, so it catches a regression from it), so its order is SEC-L1, SEC-M5, SEC-H1, SEC-M1, SEC-M4, SEC-L2, SEC-L4. Order rules this satisfies: Batch 0 first because everything else is verified by it; the payments plan before payment code; PAY-14 before DATA-13 and PAY-3 after PAY-4; PAY-2 before PAY-17; DATA-5 and DATA-6 together; DATA-3 before AUTH-3 and AUTH-10 (both ship SQL through the migrations directory); SEC-H1 before AUTH-2; SEC-L4 before AUTH-9; PI-4 before PI-5, PI-6 before PI-13 and PI-7; PI-12 and FE-22 before FE-26; FE-11 and FE-31 touch the same file in that order; FE-15 after FE-11; FE-17 after PAY-6; FE-21 after FE-32. No PR mixes a payment change with a frontend one.

# Totals

- **84 findings covered**: 64 open, 5 partial, 15 cannot verify. Each has a row above with the seven fields.
- **One status narrowed while writing this**: FE-7's status line is already guarded at `71d80af` (`!data ? null` at `page.tsx:320`), so the finding is the hero subtitle alone. It stays open, with a narrower change and a test that fails on that subtitle.
- **84 findings closed when all 15 PRs land**, except: PI-1 and PI-7 stay open until the deployed host is checked after PI-13 is live, and AUTH-5 closed on main at `71d80af`, where PR #49 merged.
- **2 rows are schema changes** and stop for his approval before any SQL runs: AUTH-3, AUTH-10. A third, DATA-16, is written so it ships without one (an advisory lock) and carries the unique-index alternative in `docs/schema-proposal.md`.
- **6 rows are verification only**: DATA-8 (the fix is PAY-10), DATA-13 (the fix is PAY-14), AUTH-8 (the fix is AUTH-2), AUTH-9 (the fix is SEC-L4), AUTH-5 (the fix merged as PR #49, on main at `71d80af`), and FE-4 (already fixed at `71d80af`, so the row is the test that keeps it that way).
- **Tests that need the CI Postgres from B0-1**: DATA-1, DATA-8, DATA-12, DATA-13, DATA-14, DATA-16, PAY-10, PAY-14, AUTH-3, AUTH-5, AUTH-10. **Tests that need the browser from B0-2**: AUTH-8, FE-9, FE-10, FE-11, FE-12, FE-16, FE-19, FE-21, FE-30, plus the visual checks inside FE-27 and FE-31.

# What this document does not claim

- It does not re-derive the counts. They are the re-audit's: 15 fixed, 5 partial, 64 open, 15 cannot verify, at `71d80af`.
- It does not fix the 15 findings the re-audit already closed.
- It does not settle the six questions only he can answer, and the two that need the deployed host. Where a row depends on one of them it says so: the 2+2 commission (PLAN-1), whether Pi echoes metadata, allows one open payment per user, or stores 7 decimals (PLAN-1), whether `created` rows exist in production (DATA-4's second case), and the host Pi actually serves (PI-7).
- It does not promise that a row's test passes on the first attempt. It promises that the test fails on `71d80af` first, which is what makes the change provable.
