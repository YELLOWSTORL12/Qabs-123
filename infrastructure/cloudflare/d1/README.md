# Cloudflare D1 schema snapshots

The `live-schema-snapshots/` directory contains read-only SQL definitions from the 15 Cloudflare D1 databases inventoried on 2026-11-20. It includes table, index, and trigger DDL only; no customer or application rows are included. These snapshots are forensic/reference baselines, not approved migration scripts. Compare them against the existing `qabs-stores-db/schema-*.sql` migration set and test each target schema in an isolated database before applying anything.
