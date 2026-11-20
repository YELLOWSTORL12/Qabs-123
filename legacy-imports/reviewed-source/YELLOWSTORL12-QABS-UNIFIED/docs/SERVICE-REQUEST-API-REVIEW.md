# Service-request candidate review — not an implementation import

> Review-only analysis of `YELLOWSTORL12/QABS-UNIFIED` branch `agent/audit-failure-no-retry-20261109`.
> No source code from that branch is imported by this note. The source branch and its files remain unchanged.
> This review is not a security certification, production acceptance, or evidence of deployment.

## Reviewed source artifacts

- `services/service-requests/index.mjs` — `16128e360aa25bb3e3209534f8ea67015d082450`
- `services/service-requests/route.mjs` — `e485591158699986bf528e462623e310bf582815`
- `services/audit/index.mjs` — `893c17230e32e9d2c74425d66839580be400d355`
- `packages/permissions/index.mjs` — `6618c5782600d34696275bc048ffad1fc1e5b1b4`
- `tests/staging-journey/contracts-api.test.mjs` — reviewed source test file
- `tests/tenant-isolation/service-requests.test.mjs` — reviewed source test file

## Useful patterns observed

- Service requests use an explicit tenant membership check before customer access.
- The list API scopes tenant users to their tenant, validates status filters, bounds pagination, and redacts requester and summary fields from operations projections.
- The state machine restricts customer and operations transitions.
- List audit events use an allowlisted shape and omit request summaries and document content.
- The synthetic audit-sink failure test asserts one sink invocation and a generic HTTP 500 without returning the internal exception text.

## Blocking gaps before any runtime adoption

1. Audit coverage is only wired to list requests. Create and status-transition mutations do not emit corresponding audit events in the reviewed route.
2. The PATCH flow reads a row and later updates by request ID only. It does not use a revision/status compare-and-swap condition, so concurrent transitions can race.
3. Create requests have no idempotency key; client retries can create multiple draft records.
4. A failed audit sink makes the list request return 500 after the database read. The test demonstrates one invocation in a synthetic harness, not durable audit delivery, outbox ordering, or retry semantics across a real platform.
5. The tests use Node's `node:sqlite` module. The source package declares Node >=22, while the destination repository's current CI workflow uses Node 20; the tests are not directly portable to that CI runtime without an approved runtime change or test adapter.
6. The reviewed security and tenant-isolation reports explicitly mark real authenticated isolation, R2 access, deployment boundaries, and independent security review as unproven.

## Decision

**Do not import or wire the service-request Worker, route, permissions, or schema into QABS runtime yet.** Preserve this note for later engineering review. Any implementation should first add mutation audit coverage, concurrency-safe transitions, idempotent creation, real D1/R2 boundary tests, and a compatible CI runtime. Production routes, bindings, customer data, and payment systems remain out of scope.
