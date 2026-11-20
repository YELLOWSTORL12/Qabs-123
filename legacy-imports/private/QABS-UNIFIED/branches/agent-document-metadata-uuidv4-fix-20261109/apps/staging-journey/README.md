# Isolated staging customer journey

This is the first executable slice for the QABS staging build. It is intentionally separate from the existing Workers and has no route or production binding.

## Implemented slice

- `POST /api/auth/register`: creates a user, pending tenant, draft store, membership, and session in D1.
- `POST /api/auth/login`: verifies a PBKDF2 password hash and creates an HttpOnly session cookie.
- `GET /api/workspace`: reads the authenticated tenant, stores, and orders.
- `POST /api/stores`: creates a draft store for an owner or manager.
- `POST /api/orders`: creates a synthetic draft order after tenant and store checks.
- `GET /healthz`: non-sensitive health response.

## Explicitly not implemented

Email verification, password recovery, MFA, billing, payment, Shopify, Resend, AI credits, file uploads, admin approval workflows, and deployment routing are not part of this slice. They remain release-blocking work.

## Staging-only deployment contract

Deploy only as a new, isolated Worker with a dedicated D1 database. Do not attach a custom domain, route, service binding, production secret, payment credential, or customer data. Apply `schema.sql` to synthetic data only.

The current Cloudflare inventory shows that the existing `qabs-digital-portal-staging` and `qabs-stores` Workers have service bindings labelled `production`; this slice must not be attached to those bindings until the environment boundary is corrected.
