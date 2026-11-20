# QABS tenant isolation report

Status: **NOT PROVEN**

## Scope

This report covers the current evidence needed to prove that one customer, merchant, store, file, order, or session cannot access another tenant's data.

## Current evidence

- A synthetic tenant-isolation preview Worker and matching D1 schema exist.
- The commerce schema contains tenant-relevant entities including stores, users, products, orders, sessions, files, and audit records.
- Existing repository tests are synthetic and do not prove production authorization or storage isolation.

## Blockers

- The current service-binding map crosses staging-labelled and production-labelled services.
- No complete authenticated E2E isolation run has been recorded against the intended deployed paths.
- No complete R2 object isolation and temporary-link test has been recorded.
- No independent security review has signed off the result.

## Required acceptance test

Create at least two synthetic tenants and verify, through authenticated API and UI flows, that each tenant cannot read, write, enumerate, infer, or download the other's stores, products, orders, files, sessions, or administrative records. Repeat against D1, R2, cache/KV, service bindings, and error paths.

Any failure is a release blocker.
