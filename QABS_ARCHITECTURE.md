# QABS architecture — observed boundaries

- GitHub `YELLOWSTORL12/Qabs-123` is the intended central source; main and draft branches differ substantially. `QABS-UNIFIED` contained only a README when inspected.
- `preview.qabs1.store` is attached to Cloudflare Pages project `qabs-portal-preview`. Its configured production branch is `fix/store-draft-contract-20261130`; do not confuse a Pages branch label with approval to release to customers.
- Its Pages `STUDIO_API` service binding points to Worker `qabs-digital-portal-staging`, D1 `cb88d911-8b7f-45d3-b361-37d88f402333`. The Worker currently self-identifies as `production-limited`; isolation and data classification are not established.
- `staging.qabs1.store/*` routes to `qabs-isolated-staging-worker-staging`, which is bound to separate D1 `bee3d2a1-def7-4e71-857e-3c21e42f809d` and an artifacts binding. Distinct resources do not by themselves prove tenant isolation.
- `portal.qabs1.store` is served by multiple Worker routes and a custom domain. Shopify and checkout are outside the scope of changes here.
- Treat data planes as separate. No database consolidation or migration is approved by this inventory.
