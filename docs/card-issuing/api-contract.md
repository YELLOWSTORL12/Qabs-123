# QABS Cards API Contract (proposed)

All routes below are proposals, not evidence of implemented endpoints. Require authenticated server-side authorization, tenant ownership checks, request validation, rate limiting, and audit logging.

## Customer endpoints
| Method | Route | Purpose |
|---|---|---|
| GET | /api/v1/cards/programs | List products available to the verified region |
| POST | /api/v1/cards/applications | Create application and record consent |
| GET | /api/v1/cards/applications/:id | Read own application status |
| GET | /api/v1/cards | List own cards with masked metadata |
| GET | /api/v1/cards/:id | Read own card metadata and controls |
| POST | /api/v1/cards/:id/activate | Request issuer-backed activation |
| POST | /api/v1/cards/:id/freeze | Freeze a card |
| POST | /api/v1/cards/:id/unfreeze | Request unfreeze subject to risk policy |
| PATCH | /api/v1/cards/:id/controls | Update supported controls |
| GET | /api/v1/cards/:id/transactions | List normalized transactions |
| POST | /api/v1/cards/:id/replace | Request replacement |
| POST | /api/v1/cards/:id/close | Request closure |
| GET | /api/v1/cards/:id/statement | Retrieve statement or secure provider link |

## Restricted admin endpoints
| Method | Route | Purpose |
|---|---|---|
| GET | /api/v1/admin/card-applications | Permission-gated review queue |
| POST | /api/v1/admin/card-applications/:id/decision | Record decision and reason |
| GET | /api/v1/admin/cards | Search masked card metadata |
| POST | /api/v1/admin/cards/:id/override | Elevated permission plus second approval |
| GET | /api/v1/admin/reconciliation | Reconciliation exceptions |
| POST | /api/v1/admin/disputes/:id/evidence | Attach evidence references |
| GET | /api/v1/admin/audit | Restricted audit search |

## Provider webhook
POST /api/v1/webhooks/cards/:provider

- Preserve raw body for signature verification.
- Verify provider signature and timestamp before accepting the event.
- Persist provider event ID under a unique constraint.
- Reject invalid signatures; never process unsigned test payloads in production.
- Process asynchronously and idempotently.
- Return only after durable receipt and follow provider retry guidance.

## Mutation headers
- Idempotency-Key: required for application submission, issue, activation, freeze/unfreeze, controls, replacement, closure, and admin decisions.
- X-Correlation-ID: optional client trace ID; generate one if absent.
- Authentication: secure session or approved OAuth flow; never expose provider API keys to clients.

## Response rules
Card responses may include id, status, type, network, last4, expiryMonth, expiryYear, currency, and supported controls. Never include full PAN, CVV, PIN, track data, or provider secrets.

Application responses distinguish submitted, under_review, approved, rejected, issued, and failed. A submitted application is not an issued card.
