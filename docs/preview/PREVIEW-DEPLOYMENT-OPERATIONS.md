# QABS Preview deployment operations

This document records the isolated Preview deployment path for the React workspace.

## Canonical Preview target

- Public origin: `https://preview.qabs1.store`
- Cloudflare Pages project: `qabs-portal-preview`
- GitHub repository: `YELLOWSTORL12/Qabs-123`
- Pages production branch: `preview/qabs-auth-gate-20261123`
- Build command: `npm run build`
- Build output: `dist`
- Active custom domain: `preview.qabs1.store`

The word **production** in the Pages deployment environment refers only to the canonical deployment slot of the dedicated Preview Pages project. It is not the QABS customer production site.

## Preview API isolation

The Pages project's `STUDIO_API` service binding points to:

- Worker: `qabs-recovered-dashboard-staging-20261110`
- Worker environment marker: `APP_ENVIRONMENT=staging`
- Application origin: `https://preview.qabs1.store`
- D1: `qabs-recovered-dashboard-staging-20261110`
- R2: `qabs-recovered-dashboard-artifacts-20261110`

Do not replace this binding with a production Worker or production database. Keep payment activation disabled in Preview.

## Branch and deployment behavior

The custom domain follows the Pages project's configured production branch, `preview/qabs-auth-gate-20261123`. A feature branch that is not included in the Pages preview-branch allowlist may receive a skipped branch deployment. To update the custom Preview domain, merge a reviewed and validated Preview PR into the configured Preview production branch, then verify the resulting Pages deployment and live smoke checks.

The workspace-store integration PR targets that Preview branch. It does not target `main`.

## Worker Builds are not the Pages deployment

The React Preview is built and served by the Pages project above. The Workers Builds configurations for `qabs-digital-portal-staging` and `qabs-123` were also attempting to run `npx wrangler preview` from the repository root. Their build logs failed because the Wrangler configuration used by those builds does not contain the required `previews` block. These Workers are not the Pages project's `STUDIO_API` binding.

To keep unrelated Worker Preview builds from blocking the Pages-only release, `previews_enabled` is now `false` for those two Worker build configurations. Their production build commands remain `npx wrangler deploy`, and their production branch settings are unchanged. **The Worker scripts and deployed versions remain present.** No Worker source, runtime traffic, routes, bindings, D1 data, or R2 objects were deleted or changed by this adjustment.

The isolated API Worker used by Pages remains `qabs-recovered-dashboard-staging-20261110`; its D1 and R2 bindings remain separate from production. The separate `qabs-isolated-staging-worker-staging` deployment configuration is not the Pages API binding and must not be substituted for it.

Do not re-enable Worker Preview builds for the two legacy Workers until each has a dedicated, reviewed Wrangler configuration, correct root directory, explicit Preview settings, and a deployment command that cannot publish to production.

## Release checks

Before treating a Preview update as deployed:

1. Confirm GitHub Actions validation succeeds for the exact commit.
2. Confirm the Pages canonical deployment references that commit and the deploy stage is successful.
3. Confirm `preview.qabs1.store` is an active Pages custom domain with HTTPS.
4. Run the read-only `npm run smoke:preview -- https://preview.qabs1.store` checks.
5. Confirm `/health` reports `environment=preview`, `api=ok`, and `payments=false`.
6. Test authenticated customer and tenant isolation separately; unauthenticated 401 checks do not prove those flows.
7. Keep Shopify, `qabs1.store`, production Workers, production data, and production DNS outside this workflow.
