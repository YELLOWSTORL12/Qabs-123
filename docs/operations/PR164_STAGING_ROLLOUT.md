# PR #164 Staging rollout

- The isolated Staging Worker is the only public entrypoint on `staging.qabs1.store`.
- The Worker handles `/api/*` and the same-origin `/studio/api/*` alias.
- Mutating requests require an issued `__Host-qabs_csrf` cookie and matching `X-CSRF-Token` header, plus a same-origin request.
- The Worker serves the React application from the branch-specific preview deployment of the existing `qabs-portal-preview` Pages project. The Pages deployment has no custom domain attached to Staging; the Worker remains the public host.
- The PR-specific project `qabs-pr164-frontend-preview` is not a deployment target.
- Staging uses only D1 `qabs-isolated-staging-db-20261110` and R2 `qabs-isolated-staging-artifacts-20261110`.
- No production, payment, DNS, or main-branch changes are part of this rollout.
