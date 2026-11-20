# QABS → Medusa catalog integration experiment — local only

**Not production code. No tenant isolation, RBAC, verified user identity, sessions, storefront, payment, or production integration. Do not deploy or use a real Medusa admin credential.** `catalog.mjs` is an isolated connector shape for a future QABS API; it is not wired into the actual QABS Portal or Studio. It uses the Medusa admin endpoint, which can access all products, and therefore must never serve merchants or real customer data. It permits only a loopback HTTP host with an explicit port and refuses redirects. These checks are development guardrails, not a production security boundary; use of an unrestricted admin token would defeat tenant isolation.

## Reproduce

Linux non-root host, Node 24, free loopback ports, and a disposable directory with Medusa 2.22.4 plus `embedded-postgres` with direct versions pinned in `deps/package.json`. The previously tested transitive dependency lockfile is not included in this branch; future installs may resolve differently and cannot be assumed identical. Review the dependency and license risks first; installing packages executes third-party lifecycle scripts and downloads code. No existing database, credentials, Docker container, domain or cloud resource is needed.

```sh
npm install --prefix experiments/medusa-adapter/deps
QABS_MEDUSA_DEPS="$PWD/experiments/medusa-adapter/deps" node experiments/medusa-adapter/run-local.mjs
node --test tests/medusa-adapter/catalog.test.mjs
```

The local harness makes a unique temporary PostgreSQL cluster and app directory, restricts servers to 127.0.0.1, creates throwaway credentials and synthetic data, applies Medusa's migrations **only to that database**, and cleans the directory on normal completion. A crash or forced termination can leave a temporary directory/process; do not point to production. This creates a synthetic administrator through the local Medusa CLI; the password exists briefly in the local process arguments, so do not use any real secret. Never collect, print or commit credentials. Unit tests use a mock fetch; they are not Medusa integration or isolation tests. The CI workflow only runs these unit tests.

## Observed results

Locally tested with existing pinned Medusa 2.22.4 dependencies and disposable PostgreSQL: 9/9 recorded steps passed after correcting product option and price fixture validation. The successful path creates a synthetic draft product via the **real** local Medusa Admin API and reads its basic fields through the experimental connector. Unauthenticated access to that API was denied. An initial local setup attempt failed because its temporary package declaration lacked the Medusa dependency; after correction, two attempts failed product fixture validation (missing options and prices). All were corrected before the successful run; no production actions occurred. The 9 checks do not establish that the actual QABS app is integrated, that a merchant can use the service, or that multi-tenant security is safe.

The local run used a previously generated lockfile with SHA-256 `9161c4b67df6f8d0efad4129e9440877ad318d8274aa616f6421856818c81118`; that file is not in this branch. Generate and review a committed lockfile before claiming a reproducible dependency tree or promoting this experiment. The GitHub integration could not accept that larger payload in this attempt.

## Blockers before any deployment or engine decision

- Source mapping and integration with existing QABS identities are incomplete; no third production account/store system should be introduced without a reviewed decision.
- This admin API is not scoped to tenants. Prove independently enforced tenant and role isolation for products, orders, inventory, customers, files, background tasks and direct access; test at least two merchants and three roles in truly isolated staging. Design a trustworthy identity boundary and least-privilege credential strategy.
- Compare Medusa and Vendure using equivalent acceptance tests, total costs, maintenance and current licensing, including Enterprise exceptions. No engine has been chosen.
- Review dependencies, secrets, session security, backup/restore, and the source-of-truth gap; complete independent human review and enforceable branch protection.
- No production deploy, Shopify modification, DNS/payment changes, or real charges.

## Follow-up: global administrators are not tenant isolation

A follow-up run used two distinct **global Medusa administrator accounts** in the same disposable instance, each creating one synthetic draft product. Both administrators could read both products using the admin catalog endpoint. Adding an arbitrary `x-tenant-id` header did not restrict that endpoint. This is expected for globally privileged administrators; it is not a claim of a Medusa vulnerability, nor a test of two merchant roles. It demonstrates that this connector must not be exposed as a tenant-scoped merchant API. Results: 16/16 recorded checks behaved as expected, but three PASS observations deliberately demonstrate global access and are **not security passes**. Invalid and missing bearer tokens were denied in this experiment.

`listTenantProducts()` is now an explicit **deny-by-default stub**, with a unit test covering two synthetic tenant labels and three role labels. This stub does not contact Medusa, implement authentication or authorization, prove isolation, or prevent direct misuse of the separate synthetic admin function. It is not wired into the actual QABS app. Tenant isolation, real merchants, roles, direct SQL, files and staging remain untested.
