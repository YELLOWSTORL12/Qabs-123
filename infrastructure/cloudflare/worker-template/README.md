# Cloudflare Worker Template — Preview Only

This directory contains a sanitized configuration example, not a deployed Worker implementation.

1. Copy `wrangler.toml.example` into the independently maintained Worker package.
2. Replace the sample D1 database UUID with the isolated preview database ID.
3. Keep production account IDs, routes, domains and secrets out of this example.
4. Apply reviewed migrations to preview only.
5. Add secrets with `wrangler secret put` in the preview environment.
6. Implement and test API handlers before setting `VITE_API_BASE_URL` to this Worker.
7. Do not bind the preview Worker to production hostnames.

The config intentionally has no route, custom domain, production environment or live payment binding. A D1 binding alone does not implement authentication, authorization or application APIs.
