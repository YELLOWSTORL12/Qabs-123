# QABS Local Demo Mode

QABS currently includes a browser-only demonstration workspace. It is not a production identity, payment, banking, DNS, or subscription service.

## Local workspace storage

- Workspace demo records are saved in the current browser under `qabs_workspace_data_v1`.
- Storage is device- and browser-specific. Clearing browser data, changing devices, or using private browsing can remove or isolate these records.
- Banking account details are intentionally excluded from automatic local persistence and JSON backup exports.
- Passwords, API keys, payment credentials, and secrets must never be added to this local workspace store.
- Browser storage is not encrypted by this application. Do not use it for sensitive production or customer information.

## Backup and restore

- Use the **Backup** action to download a JSON export marked `qabs-local-workspace-backup`, schema version 1.
- Use **Restore** to select a matching export. The application validates its format, schema version, required collections, and a 5 MB file-size limit.
- Restore asks for confirmation, triggers a download of the current workspace first, replaces the local demo data, and reloads the page.
- Keep downloaded backup files private. They may contain demo customer, staff, company, order, and support-ticket records.
- Restore is intended only for backups created by the QABS local demo export. It is not a database migration or production recovery process.

## Demo identity and tenant scope

- Login and registration are preview selectors only; the interface does not ask for, store, or verify passwords.
- Non-admin views filter stores to records owned by or explicitly assigned to the current demo profile, and company records to their owner. This is a user-interface convenience, not an authorization boundary.
- Browser state can be inspected or modified by anyone with access to the device and developer tools. Do not store real customer, legal, financial, or confidential records.
- Production multi-tenant isolation, roles, and staff permissions require authenticated server-side authorization and database policies.

## Features that are not live

Without a trusted backend and provider-side verification:
- Login, registration, roles, and password recovery are demonstration UI only.
- Payment gateway approvals do not connect or activate a payment provider.
- Domain verification does not query DNS or provision TLS certificates.
- Subscription changes do not collect payment. Invoice records remain pending.
- Refund requests are recorded locally; no money is moved.
- Bank account entries remain pending verification and do not represent verified accounts.

Do not interpret any local demo state as a real-world approval, payment, verification, publication, or completed transaction.
