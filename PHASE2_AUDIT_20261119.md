# Phase 2 — read-only audit and preview smoke checks

Observed 2026-11-19 UTC. This is a partial audit, not production certification.

## Baseline

- PR #48 was open and draft at head `a4cb2258b0dd1fb0f033be42269505a4fafe7159`, based on main `6621d85601c64f9cb3275b33cbb054b2675b61fc`. A local git bundle of fetched refs was created before local edits. It is a source backup, **not** a D1, R2, or customer-data backup.
- The PR implements browser-local demonstration state; it is not real identity or a server authorization boundary. Existing contract notes describe two different staging auth/session systems. Do not join them without a reviewed identity and authorization design.
- Cloudflare inventory returned existing Workers, four Pages projects, 15 D1 databases, three KV namespaces and six R2 buckets. No resources were created or modified. The auth staging Worker has a D1 binding and Resend secret bindings; their values were not read. It has observability enabled but query-string redaction disabled; investigate token exposure before enabling any sensitive links or logging changes.
- Three D1 schemas were inspected by table-name query only. Auth staging contains users, tenants, sessions, role assignments, stores, products, orders, subscriptions and audit tables. This does not prove their constraints, completeness, security, data integrity, or recoverability.
- Both Pages deployment configurations for `qabs-workspace-reference-preview` have a service binding to `qabs-unified-workspace-staging-v2`; its production branch is `autonomous/qabs-baseline-audit-20261118`. Preview and production configurations use the same service name. Actual data isolation is not established by this observation. Do not deploy to its production environment without explicit approval.
- Resend reports `qabs1.store` verified with sending enabled; keys exist, but presence is not a delivery test. No email was sent. The account displayed a 100/day and 3000/month limit at inspection; usage and limits can change.
- Stripe, MyFatoorah and Shopify provider accounts, sandbox credentials, webhooks and permissions were not accessible or tested. Mentions in UI are not proof of an integration.

## Tests run

- On PR #48 plus this local patch: `npm test` (3 unit tests), `npm run lint` and `npm run build` passed on Node 24. CI uses Node 20, which has not been run locally. Build emitted a >500 kB chunk warning.
- `npm run smoke:preview` passed four read-only unauthenticated checks: homepage 200 HTML, Studio config 200 JSON, Studio me 401 JSON, and workspace stores 401 JSON. Separate GET probes returned 401 for requests, project workspaces, service catalog and store workspace. Auth-staging routes `/api/v1/health` and `/api/v1/auth/me` on this preview origin returned 404. The homepage TLS certificate validated for this connection.
- CI's existing two-pattern scan on `src/` found no matches. It is not comprehensive. The patch changes `grep` to quiet mode to avoid printing matched secrets in CI logs; it does not provide a comprehensive secret scanner.
- No authenticated flows, cross-tenant access, XSS, CSRF, SQL injection, rate limits, file protection, webhook signature/idempotency, payment sandbox, provider delivery, backup/restore or browser acceptance tests were performed. 401 responses alone do not establish authorization security.

## Changes in this patch

- Adds an opt-in read-only HTTPS preview smoke script with no credentials or redirects and checks content type as well as status, plus unit tests.
- Adds `npm test` to CI. It does not enable live integration or payments, modify resources, or deploy.

## Blockers and next steps

The GitHub MCP connection returned HTTP 403 for writes; a separate review branch was subsequently created through the signed-in GitHub web interface. Review the submitted changes against the stated head; no production deployment was performed. Before changing D1/R2 or deploying, identify the authoritative isolated preview topology, back up relevant data and test restoration without touching real records, and review auth, server-side tenant isolation and provider sandbox boundaries. Do not enable real payments, change DNS, or modify the live store.
