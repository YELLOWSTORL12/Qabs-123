# Studio API client boundary

The standalone same-origin client uses HttpOnly cookie sessions (credentials: same-origin) and obtains a CSRF token from GET /studio/api/me before mutations. It never reads, persists, or sends a bearer/session token from browser storage.

The client is deliberately not connected to AppContext. The current UI remains local-demo state until authenticated end-to-end and tenant/store-ownership checks pass against an isolated test tenant. Server-side authorization remains mandatory.

The client covers config/me/login/register/logout, read-only request and store lists, and guarded request/draft mutations. It does not implement payments, checkout, Shopify, or production deployment. See QABS_API_CONTRACT_MAP.md for observed contract and feature gates.
