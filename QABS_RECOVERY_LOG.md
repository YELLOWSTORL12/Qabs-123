# QABS recovery and change log — 2026-12-02

- Identified existing recovered dashboard, commerce and formation Workers and R2 artifacts, plus backup resources. Presence is not proof of correctness or restoration.
- Confirmed the Pages Git preview branch policy excluded the existing login fix branch. After explicit owner approval, added `fix/preview-login-route-manifest-20261202` to `qabs-portal-preview` preview includes while retaining prior includes and production branch.
- Retried the skipped deployment once: preview deployment `0c2fae4f-eb75-4334-9e66-5b57b3afa042` succeeded, but live /login and /workspace/login returned 404. It is not accepted as a working login.
- Created PR #205 candidate to forward aliases to /studio and preserve canonical Origin; local focused tests and CI passed. Not deployed or merged.
- Created PR #203 candidate to restore tenant-scoped inventory location/initialization behavior; local focused tests and CI passed. Not deployed or merged.
- Observed active `qabs-digital-portal-staging` deployment `24eb3b2a-514c-45d6-89bf-337e4830a0aa`, version `b273e218-ae15-48ba-be9c-e54a8466f3ce`, annotated as rollback. This prior rollback was not made or reversed by this audit.
- No DNS, live payment, Shopify, production Worker, customer data or database migration was changed by this audit. No secrets recorded.
