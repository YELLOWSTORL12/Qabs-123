# QABS Preview migration

The main Preview hostname `preview.qabs1.store` now serves the complete Demo UI from the existing Cloudflare Pages project `qabs-123-demo`.

## Runtime map

- `preview.qabs1.store`: main customer workspace; proxied to `qabs-123-demo.pages.dev`.
- `demo.qabs1.store`: remains the standalone Demo environment and rollback/source reference.
- `/api/*`, `/health`, and `/diagnostic`: continue through the existing `API` service binding to `qabs-isolated-staging-worker-staging`.
- `/partnerships`: continues redirecting to the separate partnerships preview Worker.

## Safety boundaries

- No DNS records were changed.
- No Shopify storefront, checkout, or payment settings were changed.
- No D1/R2 data or secrets were migrated or modified.
- Demo remains online as the source/rollback reference.
- The Demo UI itself clearly labels its accounts and data as demonstration-only; its local mock state is not production persistence.

## Deployment

The Worker source is `worker.mjs`. It was uploaded to the existing Preview Worker `qabs-123-preview-c31cc600` while preserving its existing `API` service binding and compatibility date. Verify the Preview hostname and API routes before treating any feature as production-ready.
