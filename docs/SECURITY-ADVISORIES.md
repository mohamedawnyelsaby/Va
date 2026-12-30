# Runtime advisories: what is left, and what clears each one

`scripts/audit-gate.mjs` fails a build on any high or critical advisory on a
runtime dependency. The table below is the exemption list it reads: a package
named here does not fail the build, and a package that is not named here does.
An advisory that arrives quietly therefore fails the build instead of shipping.

The table is a plan, not a list of exceptions. Every row says what our code can
reach, what clears the advisory, and which major version does it, so the work to
retire each one is written down where the exemption lives. Moderate rows are
listed too, for completeness: they never block, because the gate only fails on
high and critical.

**Cleared in this batch:** `zod` GHSA-mrhx-c7xc-m3w5 (1243066) is gone. SEC-M5
took zod 3.22.4 to 4.6.7, the version the advisory names as the fix, and the
gate now reports no zod advisory at all. Its row was deleted from the table and
its exemption with it, so a zod advisory that comes back will fail the build.

| Package | Advisory | Severity | Reachable from our code? | What clears it | Which major |
|---|---|---|---|---|---|
| `postcss` | 1117015, 1124252, 1130709, 1139510 — XSS via unescaped `</style>`, arbitrary file read via attacker-controlled `sourceMappingURL` | high | No. postcss runs at build time over our own CSS, never over attacker-supplied CSS, and it is not in the deployed artifact. | postcss 16.5.3. It is pulled in by Next, so it arrives with the Next major rather than on its own. | Next 16.x (currently on 15.5.29) |
| `@stellar/stellar-sdk` | Reported against the installed 12.x line; the advisory text npm returns for it is the `toml` set below, which the SDK bundles | high | No. We use it only to build and sign the A2U transaction server-side with our own keypair; it never parses Stellar input from a visitor. | 17.5.0. | SDK major: 12.x to 17.x. Changes the signing and transaction-build API, so it needs its own change with its own gate. |
| `toml` | 1164824, 1164825, 1242862, 1242863, 1242864, 1246095 — uncontrolled recursion, prototype pollution, quadratic-complexity DoS, unbounded integer literals | high | No. It is a transitive dependency of the Stellar SDK; nothing in `src/` parses TOML. | 17.5.0, carried by the Stellar SDK bump. | Rides the SDK major above; nothing to do on its own. |
| `next` | Advisories reported against Next 15.5.29 | moderate | Partly: they are framework-level and the app runs on it. | 16.5.3. | Next 16 major. Not a batch-7 item: it is a framework upgrade with its own migration. |
| `i18next` | 1250194 — `deepExtend` recurses into inherited built-ins (DoS) | moderate | No. We pass it our own translation bundles, never attacker-supplied JSON. | 27.2.17. | i18next major: 23.x to 27.x. |

Dev-only advisories are printed by the gate as a note and never block: they are
not in the deployed artifact.
