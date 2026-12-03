# Portal release candidate verification

This branch is a preview candidate, not a production release. Its coming-soon labels cover local or incomplete store and billing experiences; the login proxy is configured for preview hosts.

## Before testing

- Verify the actual deployment snapshot points `STUDIO_API` to the intended isolated preview service; project settings alone do not establish what an existing deployment uses. Retried deployments can retain older bindings.
- Verify the deployed preview service and its dependencies are isolated from production data and external side effects before performing any write or email test.
- Use synthetic test accounts and approved test destinations only.

## Before production

- Identify and validate the production hostname routes, runtime, deployment source and service bindings independently of the Pages preview.
- Test sign-in, authorization, tenant isolation and the available workflows end to end in a suitable isolated environment.
- Confirm incomplete features are clearly labeled and cannot be mistaken for live transactions.
- Review migration and existing-account impact, prepare rollback, and run release checks before publishing.
