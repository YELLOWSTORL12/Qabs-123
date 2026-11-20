# Import review — bounded Commerce JavaScript rewrite experiment

Source repository: `YELLOWSTORL12/QABS-UNIFIED`
Source branch: `agent/commerce-script-bounded-read-20261110`

## Imported files
- `source/staging/commerce-app-js.mjs` → `legacy-imports/reviewed-source/YELLOWSTORL12-QABS-UNIFIED/source/staging/commerce-app-js.mjs` (source blob 8801cb0bfbe31ce8df76cd1d0c683978050070f5)
- `tests/staging/commerce-app-js.test.mjs` → `legacy-imports/reviewed-source/YELLOWSTORL12-QABS-UNIFIED/tests/staging/commerce-app-js.test.mjs` (source blob 58b780027aab7e66f1b1adb0123299e52f3fe4f1)

## Review outcome
Archived as reviewed source only under `legacy-imports/reviewed-source/`. These files are not wired into the active application, Worker, routing, or deployment configuration.

The experiment bounds streamed JavaScript reads to 1 MiB, rejects unsupported methods and unexpected upstream content, checks a pinned SHA-256 before patching, and fails closed on unexpected source markers. Its tests use synthetic requests and streams.

## Limitations
- The pinned digest and exact source markers are version-specific; any upstream asset change causes the rewrite to fail closed.
- This does not validate cookies, authentication, redirects beyond the separate adapter, dynamic navigation, provider flows, tenant isolation, or a deployed Worker boundary.
- The test file uses Node's test runner; no test execution is claimed by this import.
- This is not production-ready and must not be connected to live Commerce or payment flows without separate architecture and security review.

No active runtime files, secrets, workflows, migrations, Cloudflare resources, Shopify settings, DNS, payment settings, or customer data were changed. No source branch was modified.
