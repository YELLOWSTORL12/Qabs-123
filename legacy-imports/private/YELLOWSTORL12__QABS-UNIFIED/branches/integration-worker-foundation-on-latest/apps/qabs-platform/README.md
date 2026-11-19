# QABS Unified Application Workspace

This directory is the first unified application workspace, based on the reviewed `-qwer` React/Vite + Express snapshot. Original source snapshots remain preserved under `/sources`.

## Included in this integration step
- One application entry point and shared React context.
- Existing public landing, customer portal, store builder, billing, admin, template hub, and service modals.
- Qabs-123 preview-status banner reused in the unified shell.
- Existing Express API scaffold and current test suite, retained only as a development baseline.
- Static demo bearer-token fallback removed from the copied UI context. Requests now require a token actually issued by the auth API.

## Important limitations
- This is an integration workspace, not a production-ready release.
- The frontend still contains mock/local state and is not fully connected to APIs.
- Express and local JSON persistence are temporary and must be replaced by Cloudflare Workers + isolated staging D1/R2.
- Admin access remains blocked unless the server verifies an authorized session. Do not infer authorization from client state.
- No live payment, Shopify checkout, production Cloudflare resource, DNS, or customer database is connected.

## Platform foundation progress

- The approved ten-module product blueprint is documented in the central repository.
- Shared global-role definitions are in src/core/auth/roles.ts and are reused by the React app and Express development adapter.
- On app startup, a stored session token is revalidated through GET /api/auth/session; invalid or unavailable sessions fail closed to the guest state.
- Admin verification now hydrates the same server-issued identity and accepts only server-returned admin/super_admin roles.
- Local role switching is restricted to non-privileged customer/merchant preview personas.
- Existing test coverage now checks the shared role contract and the server session identity endpoint.

These changes are not yet a complete IAM solution. Email verification, password recovery, secure cookie/session rotation, rate limiting, CSRF/CORS review, tenant memberships, and full cross-tenant API coverage remain open. The current Express/local-JSON runtime is still a development adapter, not a Cloudflare deployment target.

## Local checks
Use the package scripts:
- `npm run lint`
- `npm run build`
- `npm test`

Run from this directory. The test script covers only the existing qwer test suite; it is not full E2E coverage.
