# QABS Studio consolidation checkpoint — 2026-11-21

## Decision
Keep `portal.qabs1.store/studio#/home` as the single customer workspace target. Do not replace it with a second frontend, and do not change production routing, DNS, Shopify, payment activation, or customer data during consolidation.

## Verified repository facts
- Repository: `YELLOWSTORL12/Qabs-123` (private; default branch `main`).
- The root Vite/React app currently mounts `src/App.tsx` and uses `src/context/AppContext.tsx` with `src/data/mockData.ts` and browser-local `qabs_workspace_data_v1`. This is demo/local state, not authoritative multi-customer persistence.
- `src/services/studioApi.mjs` exists as a separate same-origin client for `/studio/api`, but its source comment and architecture note explicitly say it is not wired into AppContext pending authenticated end-to-end and tenant/store-ownership tests.
- The Studio client uses same-origin credentials, an HttpOnly-cookie session boundary, and CSRF bootstrap from `/studio/api/me`; do not replace it with the legacy Bearer/sessionStorage client.
- `QABS_API_CONTRACT_MAP.md` documents the acceptance API route families (auth, requests, stores, projects, formation documents/selections, services/admin, settings) and warns that unauthenticated 401s only prove protected routes exist.
- `QABS_SOURCE_OF_TRUTH.md` says the customer portal is owned by Cloudflare Worker routes, commerce data by separate D1/Workers, and forms intake by a separate D1/Worker. Do not combine databases by name alone.

## Cloudflare preview facts checked
- Pages project `qabs-workspace-reference-preview` has active custom domain `studio-preview.qabs1.store`.
- Its latest successful deployment is commit `8922f00d6fa4e8b086a5552d4f332f145a97ccab` on branch `autonomous/qabs-baseline-audit-20261118`, with service binding `QABS_STUDIO_API` to `qabs-unified-workspace-staging-v2`.
- The named deployment branch is not present in the current GitHub repository branch search, and GitHub cannot resolve that ref. Do not overwrite this Pages project or claim its source can currently be rebuilt from this repository until the source ref is recovered.
- Direct HTTP probes from the Cloudflare execution environment were blocked by its outbound-host restriction; no live authenticated flow was tested in this checkpoint.

## Required consolidation order
1. Recover and verify the exact Git source/ref that produced the active Studio preview deployment.
2. Inventory the deployed Studio UI routes and the deployed Worker API contract from their actual source, not from archived snapshots.
3. Map each feature to one authoritative persistence service: customer identity/workspaces, requests/documents, stores/commerce, billing, support, notifications, admin/RBAC, AI usage.
4. Add typed adapters and contract tests without connecting local mock state to customer data.
5. Run synthetic two-tenant/two-store isolation, CSRF, auth, and route tests in a new isolated preview.
6. Only after successful tests, prepare a reviewable promotion; production cutover remains separately approval-gated.

## Explicit exclusions
- No data deletion or database consolidation.
- No DNS, Shopify theme/checkout, live payment, payout, customer email, or production Worker changes.
- No public claim that registration, email verification, password recovery, store creation, or service submission is operational until the corresponding live flow is tested.
- UK company formation remains excluded from the public offering as previously requested.


## Source recovery update — 2026-11-21 22:55 +03:00

The earlier source-ref blocker is resolved. The deployment branch and commit were found in the separate public source repository, not in `YELLOWSTORL12/Qabs-123`:

- Source repository: `velouraa12-design/QABS-` (public; default branch `main`).
- Source branch: `autonomous/qabs-baseline-audit-20261118` (confirmed present).
- Exact Pages deployment commit: `8922f00d6fa4e8b086a5552d4f332f145a97ccab` (confirmed resolvable in that repository).
- The same branch currently resolves to commit `4f9c6c632393d3b7711c33dd09c9da8fcdb25acb`; its latest inspected change clears stale inventory movements when no product is selected.
- The recovered source contains a Vite/React application, an Express candidate server entry (`server.ts`), and separate `qabsApi.ts` and `qabsStudioApi.ts` clients. The Studio client explicitly states that its `__Host-qdp_session`/CSRF contract is not interchangeable with the Express `qabs_session` contract.
- Therefore source recovery is PASS, but it does not authorize copying the Express backend into the portal Worker, connecting the two session systems, or replacing the deployed preview. The exact deployment source is recoverable; runtime/API authority still needs route-by-route validation.

## Current independent integration work
- Draft PR #108 in `YELLOWSTORL12/Qabs-123` wires workspace login/session bootstrap to the existing same-origin Studio API. Its latest associated GitHub Actions run `44941676738` completed with conclusion `success`.
- PR #108 remains draft. The successful CI run is not authenticated browser E2E, not tenant-isolation evidence, and not approval to merge or deploy.
- Draft PR #105 separately changes the stores home route to the native workspace UI; it remains open and requires browser/staging acceptance tests.
- No merge, production deployment, DNS change, Worker mutation, payment activation, customer-data write, or deletion was performed during this continuation.
