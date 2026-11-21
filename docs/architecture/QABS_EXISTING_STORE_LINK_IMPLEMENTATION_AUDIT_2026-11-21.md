# Existing project-to-commerce store link: source audit — 2026-11-21

## Correction to the earlier inventory
The repository already contains a cross-system store-link implementation in:
- `infrastructure/cloudflare/workers/qabs-digital-portal-staging/store-links.mjs`
- `infrastructure/cloudflare/workers/qabs-digital-portal-staging/store-links-ui-packed.mjs`
- Route import in `infrastructure/cloudflare/workers/qabs-digital-portal-staging/worker.mjs`.

Therefore it was inaccurate to say there was no implementation in the repository. The correct statement is: an implementation exists in source, but its deployed binding/configuration and end-to-end behavior have not yet been verified.

## Existing API behavior
- `GET /api/store-workspace` loads owned store projects and, through the fixed `COMMERCE` service binding, retrieves stores from the commerce Worker.
- `POST /api/store-workspace/:projectId/link` and `/unlink` require explicit `confirm: true`, project and link revisions, a project-owner membership, an active project, and a commerce store returned by the authenticated commerce session.
- The commerce lookup forwards only the `qs_session` cookie through the internal service binding; it does not accept a client-supplied URL.
- Store ownership is checked by listing stores from the authenticated commerce account; an unowned store ID is rejected.
- The route reports `accounts_merged:false`, `data_copied:false`, `template_synced:false`, `payments_activated:false`, and `publication_activated:false`.
- Linked management routes are returned only when the link is verified against the current commerce account and the project/store are eligible.

## Remaining gaps / acceptance gates
1. **Identity equivalence:** linking assumes the Studio user ID and commerce user ID represent the same person. The source does not demonstrate a verified identity federation or explicit cross-account linking. Never auto-match by email.
2. **Role coverage:** `existingProject` and the project list require project ownership; active workspace members with admin/editor roles do not get this linking capability. Decide whether this is intentional before broadening it.
3. **Runtime binding:** verify the exact deployed `COMMERCE` service binding points to the intended qabs-stores Worker/environment. Do not infer this from another Worker or legacy wrangler config.
4. **Schema/migrations:** locate and verify the D1 migrations for `project_store_links` and `project_store_link_events`, including uniqueness constraints and foreign keys.
5. **Session topology:** verify the Studio and commerce authentication cookies/session are both valid on the same origin and the service binding path. Do not forward Studio cookies as commerce identity.
6. **End-to-end tests:** test two separate synthetic accounts, each with two stores/projects, including link, duplicate link, unlink, stale revisions, suspended stores, wrong-owner store IDs, expired sessions and missing binding.
7. **UI integration:** verify the packed UI is included in the active Studio/portal build and route navigation does not open a second dashboard or bypass the existing Studio shell.

## Safe next step
Treat this existing implementation as the candidate canonical adapter. First inspect its migration files, wrangler configuration, deployment binding and tests; then run isolated staging tests. Do not create a second linking table or duplicate adapter, and do not modify production or customer records during verification.
