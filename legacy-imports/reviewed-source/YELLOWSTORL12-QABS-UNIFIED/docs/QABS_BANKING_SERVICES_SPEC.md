# QABS Banking & Payment Services — Build Specification

Status: implementation specification on a feature branch; not deployed and not connected to live financial providers.

## Customer experience

Route: `/workspace#/banking/methods`

The module is a service-request and readiness workspace, not a bank, wallet, payment processor, or guarantee of provider approval.

### Customer sections
1. Overview: explain the difference between business accounts, payment gateways, payout methods, and payment acceptance.
2. Provider directory: Stripe, PayPal, Payoneer, Wise, and Mercury as informational service categories. Availability is country-, entity-, and provider-dependent; display no universal eligibility claim.
3. Readiness assessment: country of residence, company jurisdiction/type, store platform, business activity category, expected monthly volume band, and requested service. Do not collect bank passwords, card numbers, CVV, one-time codes, API secrets, or full account credentials.
4. Application wizard: select provider/service, review requirements, consent to QABS processing, submit a service request.
5. Tracking: submitted, in_review, needs_info, approved, in_progress, completed, rejected, closed; show timestamps and safe customer-facing notes.
6. Help center: document checklist and provider-specific caveats, reviewed and versioned by operations.

## Service catalog

- Business account readiness and application assistance.
- Payment gateway readiness and application assistance.
- Existing account connection guidance.
- Payout-method troubleshooting and documentation guidance.
- Provider comparison and eligibility review.

Do not imply QABS can open accounts on a customer's behalf unless a documented provider authorization and legal basis exist.

## Data model (D1 migration required)

- `banking_provider_catalog`: provider key, display name, service types, supported jurisdictions (reviewed data), public requirements URL, status, content version.
- `banking_applications`: id, tenant_id, requester_id, provider_key, service_type, business_country, entity_country, entity_type, activity_category, volume_band, store_platform, customer_note, status, created_at, updated_at.
- `banking_application_events`: id, application_id, tenant_id, actor_id, event_type, safe_note, created_at.
- `banking_application_documents`: metadata only initially; private object storage, malware scanning, MIME/size allowlists, signed short-lived access, and retention policy must be implemented before upload is enabled.

Every read/write must derive tenant identity from the authenticated session, verify membership, and scope SQL by tenant_id. Never trust a tenant_id supplied by the browser.

## API contract

- `GET /api/banking/providers`: authenticated provider catalog.
- `GET /api/banking/applications`: authenticated tenant-scoped requests.
- `POST /api/banking/applications`: validate and create a draft/submitted request.
- `GET /api/banking/applications/:id`: tenant-scoped details and event timeline.
- Operations-only status transition endpoint with explicit role checks and immutable event history.

Rate-limit creation and validate all enums, lengths, and URLs. Return generic errors without leaking provider or account details.

## Admin workflow

Operations queue, filters, assignment, request-more-information, status transitions, internal notes separated from customer-visible notes, audit history, and export controls. Staff permissions must be least-privilege and tenant isolation must be tested with two synthetic tenants.

## Security and privacy

- No collection of credentials, card data, bank login data, OTPs, or API keys.
- No live provider onboarding or money movement in this phase.
- No automatic account activation, payment capture, payout, or transfer.
- Customer documents remain disabled until private R2 storage, malware scanning, access control, retention, and deletion workflows pass security review.
- Encrypt sensitive business metadata where appropriate; minimize collection and define retention/deletion policy.
- CSRF protections, secure HttpOnly sessions, origin checks, rate limits, audit events, and authorization tests required.
- Provider eligibility and fees must be sourced from official current documentation and clearly date-stamped.

## Release gates

1. D1 migration tested on a new isolated staging database.
2. API unit and integration tests pass.
3. Tenant A cannot read, update, or enumerate Tenant B applications.
4. Operations-only transitions and customer-visible/internal note separation pass.
5. Accessibility, Arabic RTL/English LTR, mobile, and error-state tests pass.
6. Backup/restore and rollback demonstrated.
7. Deploy to isolated staging only; production requires a separate verified release gate.

## Current blockers

The project currently has a Cloudflare D1 database quota constraint and a service-binding cycle affecting the staging topology. This specification does not authorize reuse of a synthetic/production database, binding changes, DNS changes, or deployment to production.
