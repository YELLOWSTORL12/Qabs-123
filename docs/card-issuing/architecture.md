# QABS Card Issuing Architecture

## Trust boundaries
1. QABS clients are untrusted and hold no issuer credentials.
2. QABS API authenticates users and enforces tenant ownership, RBAC, consent, and state transitions.
3. Card domain stores non-sensitive metadata and provider tokens/references only.
4. Issuer/program manager is authoritative for PAN/CVV/PIN, authorization decisions, and card status.
5. Ledger/funding provider is authoritative for posted movements and available funds.
6. Compliance operations has restricted access to KYC case metadata and evidence references.

## Provider adapter contract
Implementations should expose normalized operations:
- createCardholder(profileReference, idempotencyKey)
- submitCardApplication(cardholderReference, productCode, consentReference, idempotencyKey)
- getApplicationStatus(applicationReference)
- issueCard(applicationReference, cardType, idempotencyKey)
- getCardStatus(providerCardReference)
- activateCard(providerCardReference, activationProof, idempotencyKey)
- setCardStatus(providerCardReference, status, reason, idempotencyKey)
- updateControls(providerCardReference, controls, idempotencyKey)
- listTransactions(providerCardReference, cursor)
- verifyWebhook(headers, rawBody)
- normalizeWebhook(event)

The adapter must not return raw PAN/CVV/PIN to application services. Card display, if supported, uses provider-hosted secure fields or a provider-controlled component.

## Core domain entities
- CardProgram: provider, product, currencies, supported regions, capabilities, status.
- Cardholder: QABS user/tenant reference, provider reference, KYC state, country, consent version.
- CardApplication: requested product, card type, review state, decision, timestamps, rejection code.
- Card: provider reference, masked PAN/last four, network, type, status, expiry month/year, token reference, controls.
- CardControl: control type, value, effective time, actor, approval reference.
- CardTransaction: provider transaction reference, amount, currency, merchant descriptor/category, lifecycle status, timestamps.
- LedgerEntry: immutable debit/credit pair, account, currency, amount, source reference, idempotency key.
- Dispute: transaction reference, reason, evidence references, due date, status.
- ComplianceCase: screening reference, review status, decision, reviewer, restricted evidence pointer.
- WebhookEvent: provider event ID, signature result, received time, processing state, retry count.
- AuditEvent: actor, role, action, resource, reason, correlation ID, timestamp.

## API conventions
- Version routes under /api/v1/cards.
- Require authenticated session, tenant scoping, CSRF protection where cookie sessions are used, and server-side authorization.
- Require Idempotency-Key for every mutating provider operation.
- Return opaque QABS IDs; validate ownership of all referenced resources.
- Use stable error codes and correlation IDs; do not leak screening rules or sensitive provider responses.
- Paginate transaction and audit feeds; enforce tenant-level row isolation on every query.

## Security and operations
- Encrypt sensitive identity data at rest; minimize retention and restrict access.
- Never log identity documents, PAN, CVV, PIN, track data, access tokens, or webhook secrets.
- Verify webhook signatures against raw request body; enforce timestamp tolerance and replay protection.
- Persist webhook receipt before asynchronous processing; make handlers idempotent and retry-safe.
- Use maker-checker approval for manual issuance overrides, large limits, compliance decisions, and refunds where applicable.
- Reconcile provider transactions and ledger postings daily; surface unmatched, duplicated, delayed, and reversed events.
- Apply rate limits, device/session risk signals, anomaly detection, and step-up authentication.
- Maintain incident runbooks for lost/stolen cards, suspected fraud, provider outage, data exposure, and reconciliation breaks.
