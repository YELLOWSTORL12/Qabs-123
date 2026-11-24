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

The current workspace-store integration PR targets that Preview branch. It does not target `main`.

## Worker Builds are not the Pages deployment

The React Preview is built and served by the Pages project above. Two legacy Workers Builds configurations for `qabs-digital-portal-staging` and `qabs-123` were also watching the frontend-only branch and attempted to run `npx wrangler preview` from the repository root. The build logs showed that this command failed because the root project has no Wrangler `previews` configuration. These configurations were not the Pages API binding and were not required to build the React Pages application.

The two misconfigured Workers Builds configurations and their associated triggers have been removed. **The Worker scripts and their deployed versions remain present**; this change removed only the CI/build configuration. It did not delete or modify either Worker script, its deployed traffic, routes, runtime bindings, D1 data, or R2 objects. The Pages project's `STUDIO_API` binding remains pointed at the isolated recovered-dashboard staging Worker.

Do not recreate Worker Builds for these scripts until each has a dedicated, reviewed Wrangler configuration, correct root directory, explicit Preview settings, and a deployment command that cannot publish to production.

## Release checks

Before treating a Preview update as deployed:

1. Confirm GitHub Actions validation succeeds for the exact commit.
2. Confirm the Pages canonical deployment references that commit and the deploy stage is successful.
3. Confirm `preview.qabs1.store` is an active Pages custom domain with HTTPS.
4. Run the read-only `npm run smoke:preview -- https://preview.qabs1.store` checks.
5. Confirm `/health` reports `environment=preview`, `api=ok`, and `payments=false`.
6. Test authenticated customer and tenant isolation separately; unauthenticated 401 checks do not prove those flows.
7. Keep Shopify, `qabs1.store`, production Workers, production data, and production DNS outside this workflow.
