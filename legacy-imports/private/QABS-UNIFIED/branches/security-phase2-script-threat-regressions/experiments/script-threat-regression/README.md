# Phase 2 script: security regression experiment

**Test-only; intentionally reproduces vulnerable patterns. Not a production implementation, migration, authorization service, or deployment.** Do not run the supplied master script against this repository or any cloud account.

## Run

Node 24 and a non-root Linux host are required. Install `pg@8.23.1` and `embedded-postgres@18.6.0-beta.19` into a disposable dependency directory, then set `QABS_POC_DEPENDENCY_ROOT` to that directory and run:

```sh
QABS_POC_DEPENDENCY_ROOT=/path/to/disposable-dependencies node experiments/script-threat-regression/run.mjs
```

The harness creates a fresh temporary PostgreSQL cluster, binds only 127.0.0.1 on an ephemeral port, generates throwaway passwords, uses synthetic records, and destroys its temporary cluster after execution. It does not use Docker, any existing database, Cloudflare, customer data or production credentials. In CI, dependencies are installed in the runner's temporary directory. A process crash can prevent cleanup; do not point this harness at persistent data.

## Meaning of PASS

PASS only means an assertion behaved as expected. Assertions marked `vulnerability-reproduced` intentionally demonstrate that the script's proposed design is unsafe. Green CI for this harness **does not** mean that QABS is secure or the vulnerability is fixed. `control` cases demonstrate narrower alternative mechanics, not a production-ready architecture. The identity-mapped control depends on trusted separately authenticated database roles; a stolen role or privileged process remains a threat. The composite-FK control checks referential integrity, not complete authorization.

## Local evidence

On 2026-11-06, 13/13 assertions completed as expected with local disposable PostgreSQL and synthetic data. Four checks intentionally reproduce vulnerabilities (two direct context forgeries, a cross-tenant relationship, and an unsigned/expired bearer claim). The full local output is in `local-results.json`. It is not an independent staging, R2, production, or human-review result.
