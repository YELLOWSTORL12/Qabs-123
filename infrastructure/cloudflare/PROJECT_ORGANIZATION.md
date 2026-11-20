# QABS Project Organization

Status: organization baseline; no runtime cutover.

## Canonical ownership

- Canonical source repository: `velouraa12-design/Qabs-123`.
- Frontend hosting candidate: Cloudflare Pages project `qabs-phase1-preview`.
- Runtime services, secrets, customer data and persistent objects remain in Cloudflare.
- `main` remains unchanged by this organization pass. Work is isolated on `chore/project-structure-and-worker-inventory-20261120`.

## Repository domains

| Domain | Canonical path | Responsibility |
|---|---|---|
| Frontend application | `src/` | React/Vite presentation and client-side flows |
| Cloudflare source captures | `infrastructure/cloudflare/workers/<worker-name>/` | Versioned Worker source snapshots |
| Cloudflare capture evidence | `infrastructure/cloudflare/CAPTURE_STATUS.md` | Capture status and known gaps |
| Migration governance | `infrastructure/cloudflare/MIGRATION_REGISTER.md` | Resource safety, migration gates and approvals |
| Application architecture | `docs/architecture/APPLICATION_BASELINE_2026-11-20.md` | Verified root app structure, demo-state limits and integration sequence |
| Worker comparison | `infrastructure/cloudflare/WORKER_RECONCILIATION_2026-11-20.md` | Per-Worker reconciliation results and next actions |
| Tests | Existing test directories and CI workflows | Regression and contract validation |
| Documentation | Root and domain-level Markdown | Setup, architecture, runbooks and decisions |

## Rules for adding or moving code

1. Keep one canonical source copy per active Worker under its named folder.
2. Preserve historical snapshots until their consumers and provenance are understood.
3. Never commit credentials, secret values, customer records, D1 exports, KV values or private R2 objects.
4. Keep deployment-specific bindings and secret values in Cloudflare; commit only sanitized manifests and binding names.
5. Do not merge Worker runtimes merely because their source is similar.
6. Do not introduce Node-only runtime assumptions into Cloudflare Worker entrypoints.
7. Record source Worker name, capture date, source revision/fingerprint, binding names and verification state for each snapshot.
8. Require isolated tests and a rollback plan before any runtime replacement.
9. Keep authentication contracts versioned and consistent between frontend and Worker.
10. Keep production deployment, DNS, checkout and live payment changes outside this branch.

## Current limitations

- The root app has been documented as a browser-local demonstration, not a production service.
- Worker file equality does not establish configuration, binding, data-schema or runtime equivalence.
- Some Worker comparisons remain incomplete or inaccessible; see the reconciliation report.
- No claim is made that the platform is production-ready.

## Completion gates

- [ ] All 23 deployed Workers have a traceable source or an explicit unresolved status.
- [ ] Runtime settings and bindings have sanitized manifests.
- [ ] D1 schema and migration history are inventoried without exporting customer data.
- [ ] R2 bucket purpose, retention and consumer map are documented without copying objects.
- [ ] Frontend-to-auth API contract is selected and tested against isolated data.
- [ ] Build, unit, integration and security checks pass.
- [ ] Independent review and explicit approval precede merge or deployment.
