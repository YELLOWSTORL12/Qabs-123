# QABS Tenant-Isolation and Preview-Boundary Review — 2026-11-07

## Scope and safety

Read-only inspection of restored source and Cloudflare bindings, followed by creation of one explicitly authorized, dedicated preview-only D1 database and initialization from the reviewed Commerce schema snapshot. Only synthetic fixtures were inserted into that new database. No production Worker, D1, R2, KV, route, secret, DNS, Shopify, Stripe, payment, or customer data was modified or read.

## Local verification

- `node scripts/check.mjs`: 79 JavaScript files passed syntax validation.
- `node --test tests/critical-logic.test.mjs`: 8/8 critical logic tests passed.
- `python tests/tenant-boundary-sql.test.py`: 9/9 synthetic SQLite tenant-boundary and foreign-key assertions passed.
- Local SQLite validation of the Commerce schema snapshot: integrity check `ok`; zero foreign-key violations.
- Worker HTTP smoke tests: 13/13 passed by invoking the actual Commerce Worker's exported `fetch` handler against an in-memory SQLite-backed D1-compatible adapter with synthetic users, sessions, stores, and products.
- The Worker harness exercises routing, session hashing/lookup, owner scoping, and Origin/CSRF checks. Its adapter is a local compatibility shim, not Cloudflare workerd/Miniflare; it does not prove deployed Cloudflare runtime behavior or outbound integrations.
- These checks do not certify production E2E behavior.

## Worker-level HTTP test results

The new `docs/worker-http-smoke.test.mjs` suite passes all 13 checks: unauthenticated and invalid sessions rejected; each tenant sees only its own store; product listing is tenant-scoped; cross-tenant store access and product update are rejected; missing, hostile, or incorrect Origin/CSRF headers are rejected; a valid Origin/CSRF request creates only an owner-bound draft; and the second tenant cannot see that new store. The harness uses synthetic-only data and does not configure Shopify, Stripe, Resend, R2, external network calls, or production bindings. It uses Node.js 22's built-in experimental SQLite API.

## Tenant boundary review

### Positive controls found

- Commerce session cookie is `Secure; HttpOnly; SameSite=Strict`, with a 7-day expiry and a hashed token lookup.
- Mutating commerce API requests require exact `Origin === APP_ORIGIN` and the session CSRF token.
- Store lookup uses both `store.id` and `owner_id`; suspended stores are rejected.
- Store/product list and CRUD paths scope queries by authenticated owner or store ID.
- Product detail, image metadata, and SKU operations are scoped by both product and store IDs.
- Buyer order-draft reads and cancellation use `buyer_id`; merchant reads require `owned(...)` and then filter by both draft ID and store ID.
- Service reference access checks request ownership. Admin read access is permitted, but admin writes are blocked by the request-owner helper.
- Cart groups are owner-scoped by default; admin access is explicit. Intake updates additionally require the paid state and an owner match in the SQL update predicate.
- Vault objects use AES-GCM with additional authenticated data containing group, line, document, and purpose identifiers.
- Public storefront reads expose only active stores and published products. Checkout is explicitly reported disabled in that route.

### Important limits / review notes

- The Worker tests invoke the actual exported fetch handler but use an in-memory D1-compatible adapter; Cloudflare workerd/Miniflare and deployed Worker E2E tests remain outstanding.
- Admins intentionally have broader access to cart groups and associated document retrieval. This is a privileged support boundary and should be confirmed as an intentional policy before enabling real customer document workflows.
- Reference and vault responses explicitly report that malware/virus scanning is not verified. Do not represent uploads as malware-scanned.
- The source contains manual admin activation and provider/payment pathways. The existence of explicit confirmation checks is not a substitute for verifying real payment evidence; keep these workflows disabled for public launch until reviewed.
- Full MFA enforcement, all OAuth callbacks, outbound email, Shopify webhooks, and every service sub-route were not exhaustively tested in this pass.

## Preview environment boundary check

Read-only Cloudflare settings inspection found:

| Worker | D1 binding | R2 binding | Service bindings | Custom route |
|---|---|---|---|---|
| `qabs-stores-acceptance-preview` | separate Dashboard preview D1 | none | none | none listed |
| `qabs-services-preview` | separate Dashboard preview D1 | none | none | none listed |
| `qabs-commerce-reference-preview` | separate Dashboard/reference preview D1 | none | none | none listed |
| `qabs-engineering-isolated-preview` | none | none | none | none listed |

The three application preview Workers use a `workers.dev` APP_ORIGIN, have email login disabled, and show no R2 or service bindings. Their attached D1 schemas do not match the restored Commerce source. They are not suitable backing databases for Commerce E2E tests without separate schema initialization.

`qabs-engineering-isolated-preview` has no resource or secret bindings and is the cleanest target for static/read-only engineering previews, but it is not a complete application test environment.

### Production boundary warning

The Worker named `qabs-digital-portal-staging` is routed on `portal.qabs1.store/studio*` and has a production service binding to `qabs-stores`. It is not an isolated staging target. Do not deploy test code to it or treat its name/tag as proof of isolation.

## Dedicated Commerce preview D1 — created and initialized

Following the user's explicit approval, created:

- Name: `qabs-commerce-tenant-isolation-preview-20261107`
- D1 UUID: `2d25e890-671a-4a32-91da-69446f7fef27`
- Region: APAC (Singapore primary)
- Read replication: disabled
- Worker bindings/routes: none; the database is not attached to any Worker.
- R2/KV/service bindings: none.

The schema was applied from `qabs-dashboard-template/commerce/schema.snapshot.sql`, excluding only the local `PRAGMA foreign_keys=ON` line (D1 manages its own foreign-key behavior). Cloudflare `sqlite_master` inspection reports 112 schema objects: 58 tables, 24 indexes, and 30 triggers. The sorted type/name fingerprint exactly matches the local snapshot fingerprint:

`555f89185b717ce335d689384df1f4e0fdf2ae9da0f274cfb7391526ac0caf73`

Cloudflare normalizes stored SQL definitions, so the verification is based on the exact object-name/type inventory rather than a byte-for-byte SQL-text hash. A deliberate orphan-product insert was rejected with a foreign-key constraint error, confirming FK enforcement in this D1.

## Synthetic two-tenant D1 test

Inserted only synthetic test fixtures:
- two users with `example.test` email addresses;
- one synthetic approved plan;
- two synthetic stores owned by different users;
- one product per store;
- one buyer draft and one service request belonging to tenant B.

Eight live D1 assertions passed:
1. Tenant A cannot resolve tenant B's store using A's owner ID.
2. Tenant A's product listing returns only tenant A's product.
3. Tenant A cannot resolve tenant B's product under tenant A's store ID.
4. Tenant A cannot read tenant B's buyer draft.
5. Tenant A's buyer-draft list is empty for the synthetic dataset.
6. Tenant A cannot resolve tenant B's service request.
7. Tenant B can resolve its own buyer draft.
8. Tenant B can resolve its own store.

The foreign-key negative test also passed (the orphan insert was rejected). These are live D1 SQL-level tests, not Worker HTTP/session/CSRF tests. Synthetic fixtures remain in this dedicated preview database for repeatable regression work; no real customer data was used.

## Decision and next safe work

- **Dedicated Commerce schema target:** now available and schema object inventory matches the restored snapshot.
- **Tenant SQL isolation:** 8/8 live D1 assertions passed; foreign-key enforcement confirmed.
- **Remaining gate:** run Worker-level two-tenant HTTP tests with synthetic sessions and external providers stubbed. Do not bind this D1 to a Worker or deploy any code until its exact preview-only configuration and outbound network behavior are reviewed.
- **No production deployment:** none is authorized or performed by this review.


## Cloudflare isolated preview Worker — deployed and verified

Following the user's explicit approval, a separate read-only diagnostic Worker was created:

- Worker: `qabs-commerce-tenant-isolation-preview-20261107`
- URL: https://qabs-commerce-tenant-isolation-preview-20261107.qabs1store.workers.dev
- Dedicated D1 binding `DB`: `qabs-commerce-tenant-isolation-preview-20261107` (`2d25e890-671a-4a32-91da-69446f7fef27`).
- Settings read-back confirmed the D1 binding is the **only** binding. No secrets, service bindings, R2, KV, custom routes, or scheduled handlers are configured.
- workers.dev enabled; preview URLs disabled.
- Only GET endpoints exist: `/health` and `/__test/tenant-isolation`. Both use SELECT-only queries. The harness exposes aggregate test outcomes, not fixture IDs, emails, or row contents.
- No outbound provider integrations are configured.

Live Cloudflare Worker runtime results:
- `/health`: HTTP 200; D1 binding confirmed; 59 SQLite tables visible (including Cloudflare-managed metadata); 2 synthetic products; `readOnly=true`; `externalIntegrations=false`.
- `/__test/tenant-isolation`: HTTP 200; **10/10 read-only checks passed**, covering each tenant's store/product scope, cross-tenant store/product/buyer-draft/service-request denial, and tenant B's own buyer draft and service request access.

This proves the isolated Worker-to-D1 binding and read-only tenant SQL behavior in Cloudflare's runtime. It is intentionally a small diagnostic harness, **not** a deployment of the complete Commerce Worker source. It does not test the full application's session-cookie/CSRF middleware or production routes. The separate local actual-Worker handler harness passed 13/13 synthetic HTTP tests; Cloudflare runtime E2E of the complete Commerce application remains outstanding.

No pre-existing Worker was modified, and the dedicated D1 was not attached to any pre-existing Worker. No production D1, route, DNS, secrets, Shopify settings, payment settings, customer data, or published storefront assets were changed.


## Follow-up: full Commerce source deployed to the isolated Worker

After the initial 10/10 read-only diagnostic run, the same newly created Worker was upgraded to run the current 19-module `qabs-stores` Commerce Worker bundle. It remains isolated and uses only the dedicated preview D1 plus a plain-text `APP_ORIGIN` binding. The previous diagnostic-only `/__test/tenant-isolation` route was removed when the full source bundle replaced it.

The three modules containing global outbound HTTP calls (`worker.mjs`, `shopify-invoices.mjs`, and `alerts.mjs`) now import a preview-only `blockedFetch` implementation that rejects external fetches. No production secrets or provider credentials were copied. Read-back confirms there are no secrets, R2/KV/service bindings, custom routes, or scheduled handlers. The only bindings are D1 `DB` and plain-text `APP_ORIGIN`.

Current live runtime checks against the full Commerce Worker:
- `GET /health`: HTTP 200, `productionReady=false`.
- `GET /api/stores` without a session: HTTP 401, `authentication_required`; no tenant data returned.
- `GET /api/config`: confirms authentication by email, uploads, subscription payments, storefront checkout, custom domains, domain purchase, domain availability, and partnership financial integrations are not ready/configured.

Authenticated Cloudflare-runtime session-cookie/CSRF and cross-tenant API checks against this full source bundle remain outstanding. The earlier 10/10 Cloudflare diagnostic SQL checks and 13/13 local actual-handler tests remain separate evidence and are not being represented as full deployed-app E2E.

The initial diagnostic deployment and its 10/10 result are retained above as historical evidence; the current Worker now runs the full Commerce source with external network calls blocked.
