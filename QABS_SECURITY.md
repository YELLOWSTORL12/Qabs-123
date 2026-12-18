# QABS security — release blockers

- Verify the actual Worker, binding, data ownership and environment for each hostname; a staging name alone is insufficient. Current preview health is degraded and its bound Worker reports `production-limited`.
- Require authenticated server-side authorization, tenant/store checks, session protection and same-origin/CSRF validation for each sensitive operation.
- Keep public signup and recovery disabled unless email verification, delivery, token expiry/single-use and full flows are proven. Current live flags do not prove safe implementation.
- Test negative cases for cross-origin requests, missing sessions, role denial, cross-tenant and cross-store access, XSS, SQL injection, rate limits and private file access; audit production and staging separately.
- Use synthetic data and test payment credentials only; do not print secrets or customer data. No claims of full security verification are made by this document.
