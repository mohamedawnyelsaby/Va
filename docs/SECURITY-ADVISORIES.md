# Runtime advisories the audit gate does not block

`scripts/audit-gate.mjs` fails a build on any high or critical advisory on a
runtime dependency. Every entry below is such an advisory that `npm audit fix`
(no `--force`) could not clear without a breaking major bump, and each is
exempted by name in this file. An advisory that is not listed here still fails
the build, so a new one cannot arrive quietly.

Each line carries the reachability note: whether our code can reach the vulnerable
code, and what would clear it.

| Package | Advisory | Severity | Reachable from our code? | What clears it |
|---|---|---|---|---|
| `zod` | GHSA-mrhx-c7xc-m3w5 (1243066) — memory exhaustion validating oversized constrained collections | high | Yes in principle: every route validates its body with zod. Not reachable in practice without an attacker sending a huge constrained collection, and the rate limiter caps requests per IP before validation runs. | zod 4.6.7. This is SEC-M5's row: the major bump is its own change, with its own gate. |
| `postcss` | 1117015, 1124252, 1130709, 1139510 — XSS via unescaped `</style>`, arbitrary file read via `sourceMappingURL` | high | No. postcss runs at build time over our own CSS, never over attacker-supplied CSS, and never in the deployed artifact. | postcss 16.5.3, which arrives with the next Next major (16.x) and is not a bump this batch can take safely. |
| `@stellar/stellar-sdk` | advisories reported against the installed 12.x line | high | No. We use it only to build and sign the A2U transaction server-side with our own keypair; it never parses untrusted Stellar input. | 17.5.0, a major bump of the SDK that changes the signing API. Its own change with its own gate, not a batch-7 item. |
| `toml` | 1164824, 1164825, 1242862, 1242863, 1242864, 1246095 — recursion, prototype pollution, quadratic DoS in `toml.parse()` | high | No. It is a transitive dependency of the Stellar SDK; nothing in `src/` parses TOML. | 17.5.0, via the same Stellar SDK bump. |
| `next` | advisories reported against Next 15.5.29 | moderate | Partly: they are framework-level and the app runs on it. | 16.5.3, a Next major. Not a batch-7 item. |
| `i18next` | 1250194 — `deepExtend` recurses into inherited built-ins (DoS) | moderate | No. We pass it our own translation bundles, never attacker-supplied JSON. | 27.2.17, a major bump of i18next. |

Dev-only advisories are printed by the gate as a note and never block: they are
not in the deployed artifact.
