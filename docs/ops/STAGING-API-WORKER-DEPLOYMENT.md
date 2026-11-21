# Isolated QABS Staging API Worker

The staging CI workflow deploys `staging-worker/wrangler.toml` only after the backend validation job succeeds, and only for pushes or manual workflow dispatches on `staging/qabs-phase2-security-20261113`.

The deployment target is `qabs-isolated-staging-worker-staging` with the isolated D1 database `qabs-isolated-staging-db-20261110` and R2 bucket `qabs-isolated-staging-artifacts-20261110`.

This workflow does not deploy to the production Shopify store, production domains, or payment systems. No database migrations are run by this deployment step. If the Cloudflare deployment credential check is unavailable, the deployment step is skipped and must be reported as NOT VERIFIED.

After deployment, verify the Worker version annotations and bindings in Cloudflare before marking the release as deployed. Runtime health checks must be reported separately from deployment metadata.
