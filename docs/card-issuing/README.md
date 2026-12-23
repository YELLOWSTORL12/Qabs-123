# QABS Card Issuing / إصدار البطاقات

Status: architecture and implementation plan only. No issuer, card network, bank, KYC provider, or live-money capability is connected by this documentation.

## Product scope
- Virtual and physical debit/prepaid cards, subject to issuer and jurisdiction availability.
- Customer onboarding, identity/business verification, sanctions screening, and risk review.
- Application, issuer approval, issuance, activation, freeze/unfreeze, replacement, expiry, and closure.
- Spend limits and merchant/category/geographic controls where supported.
- Tokenized card display through issuer-hosted or PCI-compliant components. QABS APIs must never expose raw PAN/CVV/PIN.
- Auditable funding/ledger integration; QABS does not hold customer funds unless separately authorized and legally approved.
- Transactions, notifications, statements, refunds, reversals, disputes, fees, reconciliation, and support.
- Admin operations with least-privilege RBAC, maker-checker approval, audit events, and case management.
- Arabic RTL and English LTR experiences.

## Mandatory launch gates
1. Contract with a licensed issuing bank/BIN sponsor and program manager; confirm network sponsorship and permitted territories.
2. Obtain jurisdiction-specific legal/compliance approval for QABS's role, customer eligibility, funds flow, safeguarding, disclosures, and complaints.
3. Implement issuer-mandated KYC/KYB, AML, sanctions, fraud, transaction monitoring, and escalation.
4. Use issuer-hosted/tokenized cardholder-data handling. Never store PAN, CVV, PIN, magnetic-stripe data, or sensitive authentication data.
5. Complete PCI DSS scoping and required assessment with qualified specialists.
6. Implement signed webhooks, idempotency, replay protection, reconciliation, incident response, and support.
7. Pass isolated sandbox tests and independent security review before production credentials, real funds, or customer issuance.

## Architecture
- CardProviderAdapter: provider-neutral interface; provider implementations stay disabled until contracted and configured.
- CardApplicationService: eligibility, consent, KYC/KYB state, risk review, and application lifecycle.
- CardLifecycleService: issue, activate, freeze, unfreeze, replace, close, and status synchronization.
- CardControlsService: spend controls and policy validation.
- CardTransactionService: normalized transaction events, reversals, refunds, disputes, and notifications.
- CardLedgerBridge: append-only double-entry postings and reconciliation references.
- WebhookGateway: signature verification, timestamp tolerance, replay protection, durable inbox, and retries.
- ComplianceCaseService: screening outcomes, manual review, evidence references, and escalation.
- AuditService: actor, action, resource, reason, approval, timestamp, and correlation ID.

## Customer lifecycle
Draft → consent → KYC/KYB pending → screening → manual review if required → approved/rejected → issuer submission → issued → activation → active → frozen/closed/expired.

Every state transition is validated server-side and audited. The UI must not imply approval or issuance until confirmed by the issuer.

## Development stages
- Stage 0: repository discovery, threat model, requirements, and provider due diligence.
- Stage 1: isolated data model, provider interface, fake test adapter, API contracts, and tests.
- Stage 2: sandbox provider integration, webhook verification, reconciliation, and operations console.
- Stage 3: legal/compliance approval, PCI review, penetration testing, and controlled pilot.
- Stage 4: production enablement only after explicit owner approval and documented launch gates.

Local/test/sandbox only by default. No production deployment, DNS change, live payment, customer migration, or issuer activation is part of this branch.
