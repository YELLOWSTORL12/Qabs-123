# QABS runtime reconciliation — 2026-11-22

This is a redacted change record for branch `fix/portal-comprehensive-20261122`. It records routing and deployment state verified after the comprehensive portal fixes. It does not contain secrets, customer data, D1 contents, KV values, or R2 objects.

## Source of truth

- Repository: `https://github.com/velouraa12-design/Qabs-123`
- Branch: `fix/portal-comprehensive-20261122`
- Latest source commit at capture: `5ea02db460b82a20a1775c4c2d86dc1597d03a5e`

## Portal routing verified

| Route pattern | Worker | Purpose |
| --- | --- | --- |
| `portal.qabs1.store/*` | `qabs-123-preview-c31cc600` | Portal router and public preview |
| `portal.qabs1.store/studio*` | `qabs-123-preview-c31cc600` | Canonical Studio HTML and aliases |
| `portal.qabs1.store/studio/api/*` | `qabs-123-preview-c31cc600` | Studio API forwarding |
| `portal.qabs1.store/studio/formation*` | `qabs-company-formation-page` | Existing formation route preserved |
| `portal.qabs1.store/workspace/app.js` | `qabs-123-preview-c31cc600` | Studio bundle patching |

The `studio*` wildcard was reconciled to the portal router so `/studio` no longer bypasses the canonical route through the legacy Studio worker. The more-specific formation route remains unchanged.

## Current Worker deployment

- Worker: `qabs-123-preview-c31cc600`
- Deployment ID: `d3f0bfddd7024a868cd347f333fb7c1e`
- Entry point: `worker.js`
- Bindings: `API` → `qabs-unified-workspace-staging-v2`; `DIRECT_API` → `qabs-digital-portal-staging`; `STORES` → `qabs-stores`
- Deployment source: API upload

## Fixes included

- Dashboard and home ordering patch remains newline-safe after upstream source-map comments.
- Workspace login, Studio, and Studio API routes use one canonical path and no-store asset responses.
- Public bundle accessibility patch corrects service-price contrast, the onboarding step marker, and the package showcase heading level.
- Studio navigation search is exposed as a `combobox` so its `aria-expanded` and `aria-controls` attributes are valid.
- Direct `/signup` and `/admin` requests redirect to the canonical workspace auth surface with the intended hash route.

## Verification notes

- Root page Axe scan: 0 violations; 3 gradient-background color checks remain `incomplete` for manual review.
- Studio page Axe scan: 0 violations; 2 gradient-background color checks remain `incomplete` for manual review.
- This record does not imply authenticated E2E, tenant isolation, uploads, payments, or production billing are verified.
