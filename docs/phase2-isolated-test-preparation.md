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
