# QABS deployment and rollback — preliminary

1. Identify the exact commit, affected routes, service bindings, data plane and previous versions.
2. Review code, run lint/tests/build and security checks; successful Pages build alone is insufficient.
3. Verify preview isolation and that test data cannot reach customers or live systems before deployment or test writes.
4. Deploy tested commit to a preview-only branch, record commit, environment, Pages deployment ID and complete stages. Then perform functional, authorization and isolation checks with synthetic data.
5. Validate staging and acceptance before production; preserve existing Shopify, DNS, payment settings and customer data. Production requires the owner's approval and all release gates.
6. Rollback only with a verified last-known-good version, impact review and owner authorization for production changes. Preserve logs and data; do not delete resources.

Observation: `0c2fae4f-eb75-4334-9e66-5b57b3afa042` is an isolated-URL Pages preview deployment of 0396c9e, not an approved production release. Its service binding targets a Worker reporting production-limited; no test writes were performed.
