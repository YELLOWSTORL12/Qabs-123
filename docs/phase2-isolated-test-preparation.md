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

## Protected Phase 2 D1 seed workflow

The only account-seeding entry point is the manually dispatched workflow at `.github/workflows/phase2-d1-seed.yml`. It is restricted in code to `feat/phase2-services-integrations-isolated-20261124`, has no arbitrary SQL input, requests only `contents: read`, and has no deployment permission. It uses the named GitHub Environment `phase2-d1-seed` and a concurrency lock.

**Required GitHub setup before the workflow can pass its fail-closed preflight:**

1. In repository Settings -> Environments, create `phase2-d1-seed` and configure at least one authorized Required Reviewer. Disable administrator bypass if available and restrict deployment branches to the Phase 2 branch.
2. Add environment secrets `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, and `PHASE2_SEED_ENVIRONMENT_LOCK=QABS_PHASE2_D1_SEED_REVIEWED_AND_LOCKED`. The lock secret is an additional setup sentinel, not a substitute for GitHub's Required Reviewer protection.
3. Create the Cloudflare token with D1 Editor/Write scope for the single resource `qabs-services-phase2-test-20261124` only. Do not grant account-wide D1 access, Workers, R2, Queues, DNS, or other permissions. Store it only as the environment secret above.
4. Add the age public recipient as the environment variable `AGE_RECIPIENT`. Keep the corresponding private age identity offline and outside GitHub.
5. The workflow has not been dispatched. A separate explicit user approval is still required before the seed is run.

The workflow relies on GitHub's `phase2-d1-seed` Environment protection gate; it does not query the Environment protection API from `GITHUB_TOKEN`. An administrator must verify the Required Reviewer rule, deployment-branch restriction, and Cloudflare token resource scope in GitHub and Cloudflare before dispatch. The workflow cannot independently attest the token's resource policy. Until then, the workflow intentionally fails its environment-secret preflight. Also, GitHub requires a `workflow_dispatch` workflow file to exist on the repository's default branch before it can be manually dispatched. Because PR #166 must remain unmerged, this workflow is prepared on the Phase 2 branch but cannot be dispatched until it is made available on the default branch through a separately approved route. Do not merge this PR merely to enable dispatch.

## Seed behavior and fixed scope

The replacement `scripts/phase2-test-seed.mjs` is only intended to run from that protected workflow. It refuses other branches, checks the exact Cloudflare D1 UUID and name before any write, and refuses to proceed unless all six relevant table counts are zero. It creates exactly five synthetic users (four `client`, one `admin`), one workspace, one owner membership, and two `qs_team` memberships.

Passwords are generated in the runner with Node.js `crypto.randomBytes(32)`; hashes match the Worker contract: PBKDF2-HMAC-SHA256, 100,000 iterations, 16-byte random salt, and 32-byte output. The password handoff is encrypted to the supplied age public recipient before any database writes. Only the encrypted `.age` file is uploaded as a one-day artifact. Plaintext passwords and password hashes are never printed, placed in Actions outputs, or uploaded.

The post-seed verification checks five accounts, role distribution (four clients and one admin), one workspace, one owner membership, two team memberships, zero permission grants, and zero sessions. It does not create `service_requests:review` or `service_requests:read_all` grants. If an execution fails after a write, inspect D1 and the encrypted artifact before any retry; the script deliberately refuses a non-empty database.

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

## Deferred integrations

R2, email, Queues, and notifications are explicitly deferred to a later phase. No external service integration, Worker deployment, Worker secret provisioning, or DNS change is part of this seed workflow.

## Local registration

`لم يُنفّذ` — no local Wrangler/Miniflare runtime is configured in the current execution environment. Public registration remains false in the workers.dev profile.
