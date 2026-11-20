# Locked synthetic Medusa experiment

## Scope and provenance
Recovered the previously used local dependency lock after a temporary workspace access failure. Its original SHA-256 was `9161c4b67df6f8d0efad4129e9440877ad318d8274aa616f6421856818c81118`. The committed snapshot is a reconciled lockfile with exact direct declarations matching this experiment's manifest; its SHA-256 is `82270589d5f4e9f7683004d2660d98eeaaa27ba73e043f6fda987ce9ada7dcc0`. A JSON comparison found zero changes to non-root package entries between the two files; the root dependency declarations differ. This is not a claim the two files are byte-identical or that either is production-approved.

Due to the GitHub tool's per-request payload limit, the snapshot is stored as four gzip/base64 text chunks. `restore-lock.mjs` reassembles, enforces a decompression limit, checks the SHA-256 and manifest, and refuses to overwrite an existing lock. This digest detects accidental corruption but is not an external signature or independent code review; reviewers must inspect the restored JSON and dependency sources. Prefer a normal uncompressed `package-lock.json` when a suitable Git transport is available. The generated lock is not committed separately.

## Local verification
- Restored lock comparison: exact bytes and digest verified; tests for corruption, direct manifest disagreement and no overwrite passed 3/3.
- `npm ci --ignore-scripts --no-audit --no-fund` succeeded in a fresh directory on local Node 24.14.1 / npm 11.11.0 using synthetic dependencies. No package lifecycle scripts were run.
- The actual disposable PostgreSQL and Medusa localhost harness ran on this fresh installation: 16/16 recorded observations and assertions behaved as expected. Three observations deliberately demonstrate that two global administrators can see both products; they are not tenant-isolation passes. There are no actual merchant identities or integrated QABS services here.
- The real `audit-gate.mjs` run against the restored lock failed the moderate threshold: 5 low, 9 moderate, 0 high, 0 critical affected package entries at execution time. These are not necessarily unique CVEs or exploitable findings. The audit did not pass.

## CI and remaining blockers
The new workflow separately runs restoration plus clean install and the real synthetic Medusa harness, and runs the real npm audit gate. The audit job is expected to fail while moderate findings remain; do not treat it as an infrastructure error or suppress it. Observe CI results instead of assuming success. CI uses public registry access and `--ignore-scripts` for install; no production secrets or resources are configured.

The lock merely makes this synthetic dependency tree reproducible, subject to registry availability, platform and tools. It does not remediate vulnerabilities, demonstrate independent tenant isolation or approve an engine. Fix compatible dependency advisories without unsafe forced downgrades, establish tenant credentials and file boundaries, test independently isolated staging and obtain human review. No production deploy, merge, Shopify/DNS/payment change or real charge.
