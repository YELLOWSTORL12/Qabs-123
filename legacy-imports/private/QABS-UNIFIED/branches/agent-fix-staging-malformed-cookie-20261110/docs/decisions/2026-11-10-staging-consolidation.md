# Decision: isolated staging consolidation

Date: 2026-11-10
Status: proposed for review; not merged or deployed

## Decision

Use PR #86 as the consolidation base for the isolated-staging implementation because its head is based on the Shopify-sync contract branch that carries the payment/Shopify acceptance work from PR #84. Add the hosted contract-test gate and keep the implementation metadata-only and fail-closed.

PR #85 remains open and is retained for comparison. It is not closed, deleted, or merged by this decision. Its alternative entrypoint/manifest is not combined automatically because it duplicates the staging contract with different binding names and a different manifest shape.

## Why this is safer

- One proposed staging worker contract instead of two overlapping manifests.
- Only the approved synthetic D1 and R2 references are declared.
- No routes, service bindings, secrets, queues, Durable Objects, provider calls, SQL reads/writes, or R2 byte operations are introduced.
- The worker rejects non-staging or unexpected runtime keys before returning diagnostics.
- Hosted CI now executes tenant-isolation, isolated-staging, payment-contract, and Shopify-sync tests, syntax/build checks, and the high-severity npm audit.

## Explicit non-decisions

This change does not create or deploy a Worker, attach Cloudflare bindings, run a migration, write D1/R2, enable payment providers, modify Shopify, change DNS, or access customer data. It does not prove that the Cloudflare runtime binding identity or target-only permissions are correct.

## Acceptance gates before merge

1. Review the consolidated pull request and compare it with PR #85.
2. Verify the isolated Worker, D1, and R2 resources independently in Cloudflare.
3. Prove that no production service binding, route, secret, or fallback is reachable from the isolated Worker.
4. Run the hosted checks on the final head SHA and retain their URLs.
5. Perform synthetic backup/restore in the isolated resources only.
6. Keep payment sandbox and Shopify Payments eligibility as separate blocked gates; no live collection.
7. Merge only after all required gates are evidenced. Otherwise keep the PR draft.
