# QABS Unified Platform — engineering foundation

Private development workspace. This repository is a new foundation, **not** the recovered historical QABS source and not a production system. Original sources, integrations, authentication, commerce and the nine services remain unverified or unimplemented here. Shopify and existing Cloudflare services are independent and unchanged.

## Local verification
Requires Node.js 22 and npm. No application dependencies or secrets are required.

```sh
npm ci --ignore-scripts
npm run check
npm test
npm run build
```

The in-memory tenant experiment uses synthetic identities and fixtures. It demonstrates limited policy behavior only; it does not prove real authentication, authorization, database or storage isolation.

Work on feature branches based on `develop`; submit pull requests for review. Never deploy to production or change payment, DNS, Shopify, customer data or production bindings without separate approval. See `docs/architecture.md`, `docs/security.md` and `reports/EXECUTION-SUMMARY.md`.
