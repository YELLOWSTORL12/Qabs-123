# Import review — additional isolated security experiment reports

These three documents are historical, local/synthetic experiment reports from `YELLOWSTORL12/QABS-UNIFIED`. They are archived as reference material only.

- `experiments/script-threat-regression/SECURITY-REMEDIATION-REPORT.md` from `security/phase2-script-threat-regressions` → `legacy-imports/reviewed-source/YELLOWSTORL12-QABS-UNIFIED/security/SECURITY-REMEDIATION-REPORT.md` (source blob 5aa39ee1d6b36c19eed486f198b00c3fe565cbac)
- `experiments/api-private-files/README.md` from `security/api-private-file-isolation` → `legacy-imports/reviewed-source/YELLOWSTORL12-QABS-UNIFIED/security/API-PRIVATE-FILES-EXPERIMENT-REVIEW.md` (source blob 333a7bacf44ae75f1298f872c6b0e55f92de5075)
- `experiments/medusa-adapter/GLOBAL-ADMIN-BOUNDARY.md` from `security/medusa-dependency-audit-gate` → `legacy-imports/reviewed-source/YELLOWSTORL12-QABS-UNIFIED/security/MEDUSA-GLOBAL-ADMIN-BOUNDARY.md` (source blob 828c2c5ce31d8012339a8d1fc9a65e37b6da71e6)

## Review decision
- The script-threat report documents critical trust-boundary and token-validation failures reproduced in a minimal synthetic fixture. Its explicit decision is BLOCKED; it is not an accepted remediation or a deployment script.
- The private-file experiment documents local synthetic API/RLS checks and a known direct-filesystem-access limitation. It does not prove R2/object-storage isolation or production file security.
- The Medusa boundary report documents that global administrators can see each other's products in a local synthetic instance. This is expected for global admins and is not a tenant-isolation solution; it supports keeping tenant-facing Medusa integration disabled pending a real identity and least-privilege design.
- No experiment code, dependencies, local-results payloads, secrets, workflows, or migrations are imported in this PR.

No active runtime files, Cloudflare resources, Shopify settings, DNS, payment settings, or customer data were changed. No source branch was modified. These reports do not establish current production state.
