# QABS deployment and rollback — preliminary

## Intended destination

The owner designated `https://portal.qabs1.store` as the unified QABS portal and requested deployment there. This is a release target, not evidence that a release is ready or that all existing resources are redundant. Keep `preview.qabs1.store` and `staging.qabs1.store` for pre-release verification; do not redirect or replace the working portal until the release gates below are met. Changes to DNS, live payment configuration, Shopify, and customer data require the previously specified approval and safeguards.

On 2026-12-02, the portal root returned HTTP 200, but guest GETs for `/login` and `/workspace/login` returned HTTP 503 (`Session verification unavailable`), while `/studio/login`, `/studio/api/me`, and `/studio/api/store-drafts` returned HTTP 404. The portal currently uses multiple Worker routes, so deploying to the Pages preview project alone does not establish that the portal hostname has been updated. Recheck routes and behavior before any release; do not infer security or readiness from these probes.

1. Identify the exact commit, affected routes, service bindings, data plane and previous versions.
2. Review code, run lint/tests/build and security checks; successful Pages build alone is insufficient.
3. Verify preview isolation and that test data cannot reach customers or live systems before deployment or test writes.
4. Deploy tested commit to a preview-only branch, record commit, environment, Pages deployment ID and complete stages. Then perform functional, authorization and isolation checks with synthetic data.
5. Validate staging and acceptance before production; preserve existing Shopify, DNS, payment settings and customer data. The owner requested deployment to the portal; all release gates still apply.
6. Rollback only with a verified last-known-good version, impact review and owner authorization for production changes. Preserve logs and data; do not delete resources.

Observation: `0c2fae4f-eb75-4334-9e66-5b57b3afa042` is an isolated-URL Pages preview deployment of 0396c9e, not an approved production release. Its service binding targets a Worker reporting production-limited; no test writes were performed.
