# QABS Cloudflare Services Integration Baseline

Status: integration baseline only — not a production cutover.

## Source ownership

The React/Vite application in this repository remains the presentation layer. The recovered Cloudflare source archive contains three existing Worker services and schema snapshots:

- `dashboard/`: recovered dashboard/portal Worker source (original service: `qabs-digital-portal-staging`).
- `commerce/`: recovered commerce/store operations Worker source (original service: `qabs-stores`).
- `formation/`: recovered formation page/service source (original service: `qabs-company-formation-page`).

These are separate runtimes, not one deployable application. Keep them as separate Workers and connect them through explicit, authenticated service/API contracts. Do not paste Worker modules into the browser bundle.

## Current application boundary

- Frontend: React 19 + Vite 8 in `src/`.
- The current UI uses React context and mock seed data; it is not yet backed by a verified production API.
- Existing Cloudflare Pages demo: `qabs-123-demo` / `demo.qabs1.store`.
- The demo's observed latest deployment is an ad-hoc production deployment from 2026-11-12, not proof that the recovered source archive is deployed.
- Shopify remains the public storefront/checkout source of truth.

## Integration sequence

1. **Contract inventory (required before wiring):** document each Worker route, request/response schema, auth requirement, CORS policy, D1/R2 binding, and side effect. Do not infer routes from filenames.
2. **Non-production bindings:** create isolated staging Worker instances and separate test D1/R2 resources. Never bind these services to production databases or production secrets during preview.
3. **Frontend API adapter:** replace mock calls one feature at a time with typed API adapters. Keep a mock adapter for deterministic UI tests.
4. **Read-only smoke tests:** verify health, authentication, tenant isolation, and read endpoints first. Disable outbound email, payment collection, Shopify mutations, and domain changes in preview.
5. **Write-path tests:** use synthetic tenants and records only; test authorization, validation, idempotency, and rollback.
6. **Preview deploy:** deploy to a unique Pages preview URL and run acceptance tests before considering any production cutover.

## Data and security guardrails

- Do not apply either `schema.snapshot.sql` to an existing database. They are snapshots, not migration history.
- Do not merge D1 databases based on names. Compare schema, row counts, foreign-key relationships, ownership, and backup/rollback plans first.
- Do not copy customer data, R2 objects, API keys, tokens, or secrets into this repository.
- Do not change DNS, Shopify checkout, payment credentials, live payment settings, or production Worker routes as part of this integration baseline.
- Keep account, tenant, and staff authorization enforced server-side; never rely on UI visibility for access control.

## Acceptance criteria

- [ ] Worker route/API contract inventory reviewed.
- [ ] Isolated staging resources and bindings verified.
- [ ] Frontend mock-data usage mapped feature by feature.
- [ ] Authentication and tenant-isolation tests pass.
- [ ] Email/payment/Shopify/domain side effects disabled in preview.
- [ ] Build and CI pass from a committed lockfile.
- [ ] Preview smoke tests pass and deployment URL is recorded.
- [ ] Production cutover separately approved.

This document records the safe integration boundary. It does not claim that the Workers have been merged, deployed, or made production-ready.
