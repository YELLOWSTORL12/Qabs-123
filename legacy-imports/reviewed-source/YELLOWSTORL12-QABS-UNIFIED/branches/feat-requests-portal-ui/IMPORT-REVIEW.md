# Requests portal UI branch snapshot — review only

Source: `YELLOWSTORL12/QABS-UNIFIED`, branch `feat/requests-portal-ui`.
Comparison baseline: `integration/worker-foundation-on-latest` (9 commits ahead, 0 behind; 6 changed files).
This import preserves the three changed QABS platform UI/context files and the two Worker API files from that branch.

## Scope
- PortalView.tsx: service request portal UI and related presentation.
- AppContext.tsx: portal state/context changes.
- FormationWizardModal.tsx: formation request wizard changes.
- Worker API entry point and synthetic request tests: updated source counterpart, retained for comparison.

## Boundaries
- Files are stored under legacy-imports only; they are not active runtime files.
- This is a source snapshot, not a cherry-pick or merge into the platform app.
- The source branch is based on a later worker foundation; integration with the Qabs-123 app snapshot must be reviewed for component/API/type compatibility.
- No secrets, live customer data, runtime configuration, dependencies, or migrations are included.
- No Worker, D1, R2, Pages, DNS, Shopify, payment, email, or production settings were changed.
- Do not deploy this snapshot. Review UI/API contracts and reconcile with PR #68 and PR #73 before activating any code.
