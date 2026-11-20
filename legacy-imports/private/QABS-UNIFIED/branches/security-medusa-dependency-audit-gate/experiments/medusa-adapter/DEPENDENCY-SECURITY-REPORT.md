# Medusa dependency audit — local synthetic experiment

## Scope and evidence
On 2026-11-07 the actual previously installed synthetic Medusa PoC tree was audited against the public npm registry with `npm audit --omit=dev --audit-level=moderate --json`. The local lockfile had SHA-256 `9161c4b67df6f8d0efad4129e9440877ad318d8274aa616f6421856818c81118`. It is not committed in this branch. The audit is time-sensitive and concerns this exact recorded tree, not production, another install, or the incomplete branch dependency manifest.

The registry reported **14 affected package entries**: 5 low, 9 moderate, 0 high, 0 critical. These are not necessarily 14 distinct CVEs or independently exploitable vulnerabilities. `audit-gate.mjs` returned exit 1 against the local tree at a moderate threshold, as expected. A missing lockfile returned exit 2 rather than a false pass. A first attempt failed because the same empty file was configured as both npm config files; the tool was corrected to use two distinct temporary empty configs and rerun successfully. No secrets, audit response contents or production data are published.

Direct advisories in the reported paths include:
- ajv ReDoS with `$data`: https://github.com/advisories/GHSA-2g4f-4pwh-qvx6
- uuid buffer bounds: https://github.com/advisories/GHSA-w5hq-g745-h8pq
- deepmerge prototype poisoning: https://github.com/advisories/GHSA-gcqx-w48m-w2h4

Evaluate actual reachability and applicability before concluding exploitable or safe. Other entries are indirect reporting chains; absence of high/critical entries is not proof of security.

## Attempted remediation
In a separate temporary copy with exact direct version declarations, `npm audit fix --package-lock-only --ignore-scripts` exited 1; the subsequent audit still reported 5 low and 9 moderate. It changed lock resolution entries but did not remove these reported findings. The tool proposed a major change to Medusa 1.x for part of the dependency graph; this was not applied. No forced or unreviewed override was used. Safe compatible upgrades, reachability review and retesting are still required.

## Gate and limits
`node experiments/medusa-adapter/audit-gate.mjs <directory>` runs npm audit on a directory that already contains `package.json` and `package-lock.json`, at a moderate-or-higher threshold. It returns 0 for a clean gate, 1 for findings at/above threshold and 2 when an audit cannot be trusted or performed. It outputs summary counts only. It uses isolated empty npm user/global config and the public npm registry, and does not install packages. Use only a reviewed synthetic test directory: project-level npm configuration and package metadata can still affect npm, and this is not a sandbox for arbitrary untrusted input.

CI here unit-tests the gate using fabricated audit responses; it does **not** run an actual npm audit or Medusa. The dependency lockfile is not available in the repository, so neither the audit nor exact dependency installation can currently be reproduced from this branch alone. Obtain a reviewed lockfile and rerun on a clean isolated environment before using this as a release gate. The gate does not prove absence of vulnerabilities and is not required by `main` protection.

No engine has been selected. Tenant isolation, files, integration, independent review, staging, security and deployment acceptance remain separate blockers. No production changes, deployment or merge.
