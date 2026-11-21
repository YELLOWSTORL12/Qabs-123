import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const config = readFileSync(new URL('../staging-worker/wrangler.toml', import.meta.url), 'utf8');

test('API Worker deploy manifest targets only the isolated QABS Staging Worker', () => {
  assert.match(config, /^name = "qabs-isolated-staging-worker-staging"$/m);
  assert.match(config, /^main = "entrypoint\.mjs"$/m);
  assert.match(config, /^workers_dev = true$/m);
  assert.match(config, /^compatibility_date = "2026-11-12"$/m);
  assert.match(config, /^binding = "DB"$/m);
  assert.match(config, /^database_name = "qabs-isolated-staging-db-20261110"$/m);
  assert.match(config, /^database_id = "bee3d2a1-def7-4e71-857e-3c21e42f809d"$/m);
  assert.match(config, /^binding = "ARTIFACTS"$/m);
  assert.match(config, /^bucket_name = "qabs-isolated-staging-artifacts-20261110"$/m);
  assert.match(config, /^QABS_STAGING_ENV = "staging"$/m);
  assert.match(config, /^QABS_STAGING_D1_UUID = "bee3d2a1-def7-4e71-857e-3c21e42f809d"$/m);
  assert.match(config, /^QABS_STAGING_D1_NAME = "qabs-isolated-staging-db-20261110"$/m);
  assert.match(config, /^QABS_STAGING_R2_BUCKET = "qabs-isolated-staging-artifacts-20261110"$/m);
});

test('API Worker manifest contains no routes, external services, secrets, or migrations', () => {
  for (const forbidden of [/^routes\s*=/m, /^\[\[services\]\]/m, /^\[\[queues\./m, /^\[\[kv_namespaces\]\]/m, /^\[\[durable_objects\./m, /^\[\[secrets\]\]/m, /^\[migrations\]/m]) {
    assert.doesNotMatch(config, forbidden);
  }
});
