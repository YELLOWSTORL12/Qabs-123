# QABS-UNIFIED branch triage plan — 2026-11-20 (name-based, UNVERIFIED)

Status: DRAFT for review, on a work branch (not merged to main).
Basis: branch NAMES from `private/PRIVATE_BRANCH_INVENTORY.json` only.
No branch content was read: `YELLOWSTORL12/QABS-UNIFIED` is not accessible to this session's GitHub credential
(add_repo: "not found or no access"). Categories below are guesses from names and must be confirmed per file.

Counts: 103 refs = 1 `main` + 102 non-default. Of the 102: 57 matched a priority keyword, 45 uncategorized (includes `develop`, `integration/*`, `staging/*`).

## Priority queue (user order) — first files to read once access exists
1. Order/ticket results: `fix/support-ticket-result-20261107`, `fix/product-import-result-20261107`
2. Creation / idempotency: `fix/service-draft-idempotency-20261107`, `fix/auth-signup-idempotency-hardening`
3. Product import: `fix/product-import-result-20261107`, `experiment/medusa-synthetic-catalog-adapter` (experiment: license/security review first)
4. Store data: `fix/store-brief-revision-20261107`, `agent/recovered-store-source-20261110`, `test/synthetic-schema-restore-20261107`
5. Documents/IDs: `agent/document-metadata-uuidv4-fix-20261109`, `agent/document-metadata-entropy-guard-20261109`, `agent/document-metadata-contract-20261109`, `test/synthetic-id-collision-20261108`
6. Auth/sessions/RBAC: `security/local-login-attempt-limits`, `security/auth-hash-concurrency`, `fix/auth-pbkdf2-cloudflare-limit-20261115`, `agent/role-session-contract-20261109`, `agent/role-compat-review-fix-20261109`, `fix/requests-tenant-rbac-safety`
7. Tenant isolation: `security/rls-pooling-isolation-tests`, `security/api-private-file-isolation`, `agent/cloudflare-isolation-gate-20261110`, `audit/restored-commerce-isolation-tests`
8. Workers/API: `feat/worker-service-requests-api`, `agent/commerce-prefix-routing-20261110`, `test/isolated-workerd-smoke-20261107`
9. DB/migrations: `fix/service-review-d1-trigger-20261107`, `security/postgres-rls-review`, `security/api-postgres-rls-integration`
10. Admin/frontend: `feat/requests-portal-ui`, `fix/service-admin-selection-preview`, `security/medusa-global-admin-boundary`

## Do NOT promote without separate review (by name)
- Payment: `agent/payment-ecosystem-contracts-20261109`, `agent/payment-status-transitions-20261109`, `agent/qabs-banking-services-20261109`, `fix/linked-checkout-explicit-test-flag` (checkout/payment are out of scope)
- Shopify: `agent/shopify-sync-contract-20261109`, `agent/shopify-sync-guard-20261109`
- Broad snapshots: `agent/qabs-full-build-20261108`, `feat/qabs-complete-workspace-rebuild`, `feat/qabs-complete-template`, `feature/qabs-complete-control-center`, `integration/merge-seven-repositories`, `source/recovered-baseline-20261107`
- Staging/deploy: `staging/qabs-unified-preview-20261114`, `infra/auth-staging-worker-config-20261115`, `agent/isolated-staging-*`
- Crypto experiment: `phase2/p0-crypto-local-experiment-20261106`

## Gaps
- Not verified: file lists, diffs, secrets, licenses, dependencies on unported files/schema.
- Dependency rule: no single fix is moved if it depends on unported files or DB schema.
