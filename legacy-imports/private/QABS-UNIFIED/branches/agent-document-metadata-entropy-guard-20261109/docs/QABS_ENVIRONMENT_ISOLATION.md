# QABS environment isolation

Status: **BLOCKED FOR PRODUCTION RELEASE**

## Environments

- Local development
- Staging/preview
- Production

## Current observations

- `qabs-digital-portal-staging` has a service binding named `COMMERCE` targeting `qabs-stores` with environment `production`.
- `qabs-stores` has a service binding named `STUDIO` targeting `qabs-digital-portal-staging` with environment `production`.
- `test.qabs1.store` is attached to a Worker whose environment metadata is also `production`.

## Required remediation

1. Establish separate staging service names and bindings.
2. Establish separate staging D1 and R2 resources.
3. Verify that staging identities cannot access production rows or objects.
4. Remove or replace cross-environment production bindings in staging.
5. Add automated checks that fail when preview configuration references production data resources.
6. Test rollback without touching customer data.

## Release gate

No production route or binding changes until the isolation tests pass and an independent reviewer confirms the environment map.
