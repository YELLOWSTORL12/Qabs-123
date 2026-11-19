# Imported QABS Unified platform app snapshot

- Source repository: `YELLOWSTORL12/QABS-UNIFIED`
- Source branch: `integration/worker-foundation-on-latest`
- Source commit: `227fd4080a523f88076c56b1926a01db3b4f13a8`
- Source path: `apps/qabs-platform/`
- Destination: this directory
- Capture date: 2026-11-20

## Contents
- 53 files copied into this private repository: 49 text/source/documentation/configuration files plus four binary assets.
- The four binary assets reuse existing Git blob objects already present in Qabs-123 (two images and two logo paths); no binary bytes were re-encoded.
- Source files include the React/Vite UI, Express development server, test suite, SQL schema reference, architecture/security docs, package metadata, and static assets.

## Security review
- High-confidence scans found no private-key blocks, Stripe/Resend keys, webhook secrets, AWS access-key IDs, JWT literals, credential URLs, or long hard-coded bearer tokens in the imported text files.
- The source branch's security notes state that demo credentials/session identifiers were randomized and the default encryption key removed; `VAULT_ENCRYPTION_SECRET` is required outside tests. Verify this in a full review before running the server.
- `mockData.ts` and the public inventory files are retained as source artifacts; review them for synthetic-versus-real data before using them in a live environment.
- No `.env` values, customer database exports, or production secrets were copied.

## Important limitations
- This is a branch snapshot of `apps/qabs-platform`, not a full mirror of all 103 QABS-UNIFIED branches or their Git history.
- The source README and integration notes explicitly describe this app as a development baseline: Express and local JSON persistence remain, the frontend still contains mock/local state, and Cloudflare D1/R2 are not wired.
- It has not been built or tested in the destination repository. Do not deploy it or treat it as the canonical app until its dependencies, environment variables, auth boundaries, persistence, and tenant isolation are verified.
- The source repository and all original branches remain unchanged.

## Source-branch CI evidence
The source commit `227fd4080a523f88076c56b1926a01db3b4f13a8` has three completed successful GitHub Actions runs in the source repository:
- QABS Platform frontend checks — success.
- Verify unified QABS application — success.
- QABS Worker API foundation — success.

These are source-repository checks only. They do not prove that the copied files build in Qabs-123 or that the app is production-ready. The destination PR remains unmerged and requires its own validation.
