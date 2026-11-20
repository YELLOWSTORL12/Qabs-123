# Synthetic API + RLS + file bytes — local security experiment

This is a dependent experiment built on PR #8, not production code. It starts disposable loopback HTTP and PostgreSQL servers with synthetic records, and creates a private temporary local directory for synthetic file bytes. File metadata is protected by forced RLS and per-tenant PostgreSQL logins. The API uses server-owned user/tenant/role fixtures and generates random storage keys; it validates IDs and size, and rejects unauthorized file access. No public URLs or real users are used. It removes only its own temporary directory.

## Evidence and interpretation
The 46-case local run includes the prior 32 product/auth integration cases plus 14 file-related cases. It tests two tenants and owner/manager/viewer roles: authorized reads and writes, cross-tenant API and metadata denial, forged headers/body, duplicate IDs, invalid file data, revocation and expiry. The case named `direct filesystem access ... known blocker demonstrated` passes because it successfully demonstrates a serious limitation: the hosting process can read the other tenant's bytes directly. Therefore a passing case is **not** proof of defense against a compromised service process or direct storage access.

The checks do not cover R2, object-storage policies, signed URLs, external/direct paths, file type/content validation, malware, encryption/key isolation, background jobs, concurrency crashes, durable cleanup, or backups. All file bytes share one OS process and directory; filesystem permissions protect against other OS users only, not the running service. Random keys are not a substitute for authorization. No actual QABS service, staging or production was tested. The experiment inherits synthetic login and all limitations of `experiments/api-postgres-rls/README.md`, including synchronous password checks and ephemeral sessions; no independent review has occurred. Do not deploy or use real credentials/customer data.

## Run
Set up the pinned disposable dependency directory in `experiments/postgres-rls/README.md`, then:

```sh
QABS_POC_DEPENDENCY_ROOT=/tmp/qabs-rls-deps node experiments/api-private-files/run.mjs
```
