# Recovered QABS Worker source baseline (not production-ready)

This directory links the source snapshot from `velouraa12-design/qabs-unified-dashboard-template` commit `eaca3945d45695efe5cf00d7dc19ea3b1de5f3d7` into the engineering workspace without modifying earlier work. It contains 30 verbatim base64 chunks of one ZIP. ZIP SHA-256: `32cff0259acdd30ede5c8ce4f4d916e9c3e3fe924c3d20cc4f2c1885510bd79d`. A matching digest proves snapshot consistency, not independent provenance or equality with current deployed versions.

The snapshot contains three distinct Workers: `dashboard/`, `commerce/`, and `formation/`, plus two database schema snapshots; it is not an integrated production release, migration history, customer-data backup, or deployment configuration. Do not use production bindings, secrets, emails, payment providers, or data for tests.

## Restore and verify locally

```sh
python3 source/restore.py /tmp/qabs-source
(cd /tmp/qabs-source && node scripts/check.mjs)
QABS_ARCHIVE_ROOT=/tmp/qabs-source node source/recovered-tests/commerce-http-isolation.mjs
```

Choose a new output directory. The restoration checks the digest and ZIP integrity and refuses unsafe paths and overwrite. CI also runs the existing critical logic, HTTP shim and synthetic SQL tests. CI also round-trips synthetic SQLite databases with the recovered schema, checking schema, fixture rows, integrity and foreign keys. This is not a D1 or customer-data backup. The tests use synthetic data and local SQLite shims, not Cloudflare D1 or real external providers. Their success does not certify tenant isolation, full features, current deployment, or production security.
