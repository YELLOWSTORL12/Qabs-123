# Cloudflare Worker Template — Preview Only

This directory contains a preview-only Cloudflare Worker implementation and a sanitized configuration example. It is not deployed.

1. Copy `wrangler.toml.example` into the independently maintained Worker package.
2. Replace the sample D1 database UUID with the isolated preview database ID.
3. Keep production account IDs, routes, domains and secrets out of this example.
4. Apply reviewed migrations to preview only.
5. Add secrets with `wrangler secret put` in the preview environment.
6. Run `npm test` and review the Worker source before connecting the preview frontend. The Worker currently implements register, login, session lookup and logout; password recovery intentionally returns 503 until a verified email-delivery flow is added.
7. Set `APP_ORIGIN` to the exact preview origin and use a separate preview D1 database.
7. Do not bind the preview Worker to production hostnames.

The config intentionally has no route, custom domain, production environment or live payment binding. A D1 binding alone does not implement authentication, authorization or application APIs.
