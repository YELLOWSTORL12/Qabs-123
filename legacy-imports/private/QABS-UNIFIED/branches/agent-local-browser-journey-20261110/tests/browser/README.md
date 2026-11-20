# Local synthetic customer portal browser rehearsal

This is a local-only test of the `apps/customer-portal` UI and selected `apps/staging-journey` worker paths. It serves only loopback addresses, aborts all browser requests outside its ephemeral server, uses synthetic identities, and stores all data in in-memory SQLite. No Cloudflare, real accounts, network services, or real payments are used.

Prerequisites: Node.js 22 or later with `node:sqlite`, a separately installed Playwright package (the local run used 1.63.0), and a compatible local Chromium. Playwright is not pinned or installed by this repository. Set `CHROMIUM_PATH` to the local browser executable; the local run used `/usr/local/bin/chromium`. Do not point the script at a remote server or production resources.

```sh
CHROMIUM_PATH=/path/to/chromium node --test tests/browser/customer-portal.local.cjs
```

Checks include visibility of auth/workspace views and tabs; registration, secure/HttpOnly/SameSite cookie flags, logout and login; draft product, cart, order, synthetic customer, banking metadata and additional draft store; selected browser-to-API cross-tenant denials; and a direct worker foreign-origin rejection. These are a single local scenario, not comprehensive RBAC, hosted E2E, real Cloudflare D1/R2, distributed concurrency, recovery, upload/temporary URL, external provider or production isolation tests. The D1 adapter is a narrow in-memory SQLite simulation, not Cloudflare D1. There is no upload/files UI or service-request UI in this scenario. Hosted CI and browser E2E remain blocked until a reproducible dependency/browser setup and an isolated target are independently verified.
