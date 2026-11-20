# Architecture and module map

Status: planned except the explicitly synthetic tenant policy experiment. The historical QABS source has not been established. No engine has been selected.

- `apps/{portal,studio,storefront,admin,dashboard}`: planned user-facing applications. Acceptance: responsive Arabic RTL and English LTR, authenticated flows and end-to-end tests.
- `services/{authentication,authorization,tenants,stores,catalog,inventory,customers,orders,payments,subscriptions,formation,compliance,branding,marketing,consulting,notifications,files}`: planned backend boundaries. Acceptance: documented APIs, server-side authorization, error handling, tenant isolation and relevant integration tests; payment activation requires separate approval.
- `packages/{ui,shared,permissions,localization,validation,configuration}`: planned shared contracts/components. Acceptance: versioned interfaces and unit tests.
- `infrastructure/{cloudflare,database,storage,queues,deployment,monitoring}`: planned adapters and environment configuration. Acceptance: verified isolated resources, no secrets in Git, documented rollback.
- `tests/{unit,integration,tenant-isolation,authorization,security,performance,acceptance}`: planned evidence suites. Only the synthetic tenant experiment currently exists.
- `experiments/tenant-isolation`: minimal in-memory policy demonstration; no actual authentication, database or production guarantees.

Do not merge production databases or link accounts based solely on email. Shopify remains independent. Integrate systems only through documented decisions and verified sources.
