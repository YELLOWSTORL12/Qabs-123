# Phase 2 isolated test preparation

This profile is intentionally separate from Staging and Production.

## Fixed target

- Worker name: `qabs-services-phase2-preview`
- Origin: `https://qabs-services-phase2-preview.qabs1store.workers.dev`
- Application base path: `/studio`
- D1 name: `qabs-services-phase2-test-20261124`
- D1 ID: `e1e71a81-32d6-43fb-9259-9fcaceeeda5f`
- Public registration: disabled (`REGISTRATION_ENABLED=false`)
- R2, email, queues, and notification bindings: none.

The Worker entry point rejects requests unless the configured `PHASE2_TEST_GATE` secret is present and the request includes the independent `X-QABS-Phase2-Gate` header. It also checks the exact preview origin before routing. The previous redirect to the shared Staging Worker hostname is removed. The gate does not replace application cookies, CSRF validation, or reauthentication.

## Seed procedure

Run from the repository root with Node.js 20+ and a Cloudflare API token restricted to D1 read/write for this account:

```sh
CLOUDFLARE_ACCOUNT_ID=... CLOUDFLARE_API_TOKEN=... node scripts/phase2-test-seed.mjs
```

The script verifies the exact database ID and name before writing. It creates two client users, two client-role users who are team members, one admin, one workspace owned by client 1, and two `qs_team` memberships. It creates no sessions and no permission grants. All five passwords are generated randomly and PBKDF2-HMAC-SHA256 hashed with 100,000 iterations, a 16-byte random salt, and a 32-byte derived key. Plaintext passwords are written only to a mode-0600 local file named `.qabs-phase2-test-credentials.json`, which is ignored by Git. The script never prints passwords or hashes.

The seed script refuses to overwrite an existing credential file or seed if any of the five email identities already exist. Do not rerun after an ambiguous failure until D1 has been inspected.

## Build verification

Run:

```sh
npm run test:phase2-worker
```

This bundles `worker.mjs` with all static imports using the repository's esbuild dependency and checks the isolated Wrangler profile. The test is part of the normal `npm test` glob as well.

## Not performed / deployment gate

- **Synthetic accounts and workspace:** لم يُنفّذ. The direct D1 seed write was blocked by the connected tool's safety checks. The seed utility is committed for a controlled local run; no account, workspace, or team-member rows were inserted by this task.
- **PHASE2_TEST_GATE Cloudflare Worker Secret:** not provisioned. No preview Worker is deployed yet, and provisioning a script secret requires a target Worker script. At the separately approved deployment step, set it with `wrangler secret put PHASE2_TEST_GATE --config infrastructure/cloudflare/workers/qabs-digital-portal-staging/wrangler.phase2-preview.toml`. Use a high-entropy value (at least 32 characters), deliver it out-of-band, and do not commit it.
- **Full bundle build:** run through CI after this commit; no local build claim is made here.
- **Local public registration:** لم يُنفّذ. No local Wrangler/Miniflare runtime is configured in this environment. Do not enable registration on workers.dev.
- **HTTP E2E:** not run. It is intentionally deferred until after explicit approval to deploy the isolated preview and configure the gate secret.
- No Worker deployment, PR merge, Staging/Production change, R2, email, or notification integration is part of this checkpoint.


## Follow-up verification checkpoint (2026-11-24)

- CI now invokes `npm run test:phase2-worker` after the general automated test step.
- CI is configured to run on pushes to the Phase 2 feature branch and PRs targeting the Phase 1 branch, because PR #166 is stacked on Phase 1.
- The bundle test entry point is the complete `worker.mjs`; esbuild bundles its static dependency graph and records the input manifest. The test checks that `services-api.mjs` and more than 20 source inputs are included.
- Gate integration tests exercise the Worker entry point: missing header -> 404; correct header -> application API response; Staging and production hostnames -> 404 even with a correct gate header.
- Wrangler checks require exactly the dedicated preview profile, exact D1 name/ID, registration false, and no R2, email, or queue bindings.
- The first CI attempt exposed a test-fixture issue: `/studio/health` is a page path that intentionally redirects to the workspace alias. The fixture was corrected to call `/studio/api/config`. The subsequent full CI run completed successfully, including the dedicated Worker bundle and gate test step.

## Safe account-seed proposal — NOT EXECUTED

Do not run `scripts/phase2-test-seed.mjs` from a local workstation or GitHub Actions as currently written. Its current credential output is plaintext (mode 0600 locally) and its Cloudflare D1 API batch request shape has not been validated against a live no-write request. It is a draft utility, not an approved/verified seeding mechanism.

Recommended reviewed mechanism:
1. Add a dedicated manually dispatched GitHub Actions workflow with a required protected Environment named `phase2-d1-seed`; require an authorized human reviewer before the job can access environment secrets.
2. Use an Environment-scoped Cloudflare API token restricted to this account and D1 read/write, and hard-code/assert the exact database ID and name before any write. Never use a general account token.
3. Run only on the Phase 2 branch, with workflow_dispatch inputs restricted to a fixed action (seed; no arbitrary SQL), concurrency locked to this D1, and no deployment permissions.
4. Generate five random passwords inside the runner, derive hashes using the Worker-compatible PBKDF2-HMAC-SHA256 parameters, and insert using a validated D1 API operation. No passwords or hashes in stdout, step outputs, artifacts, annotations, or GitHub logs.
5. Encrypt the generated password handoff with an operator-controlled age public key (public recipient only in a GitHub variable). Upload only the encrypted file as a short-retention artifact; the matching private key stays offline with the operator. The workflow must fail if encryption or D1 identity validation fails.
6. Verify only non-secret facts after insertion: five account rows, one workspace, owner membership, two team memberships, zero permission grants, zero sessions, and role distribution of four clients plus one admin. Never query or emit password hashes.
7. Require separate explicit approval before dispatching the seed workflow. This workflow is not to be added/run until the user approves the plan.

This method creates no credentials now. It is intentionally separate from the later Worker deployment and from the admin permission-grant route.

## Local registration

`لم يُنفّذ` — no local Wrangler/Miniflare runtime is configured in the current execution environment. Public registration remains false in the workers.dev profile.
