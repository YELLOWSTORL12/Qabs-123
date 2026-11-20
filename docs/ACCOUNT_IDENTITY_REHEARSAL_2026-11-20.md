# Synthetic account identity rehearsal

These files are an offline, in-memory identity-conflict model, not an account migration tool. No database, Cloudflare service, customer record, credential, email, or live network endpoint is read or changed. Do not feed it real customer records.

The eight local Node tests passed on 2026-11-20 using fabricated identifiers. The model marks different IDs with the same normalized email, same IDs with different emails, crossed matches, and duplicated source identities for manual review. Ambiguous destination fixtures fail closed. Even an apparent match is only a candidate; no account, role, password, store, tenant relationship, or session is written. Its simplistic normalization is not an approved production identity rule.

This does not prove real account ownership, password compatibility, source provenance, consent, database restoration, tenant isolation, or login readiness. No production cutover or migration is authorized by this rehearsal.
