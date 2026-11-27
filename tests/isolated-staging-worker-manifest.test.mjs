import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { assertIsolatedManifest } from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/manifest-guard.mjs';

const manifestPath = new URL('../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/wrangler.json', import.meta.url);
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));

test('isolated staging Worker manifest targets only the approved staging resources', () => {
  assert.equal(assertIsolatedManifest(manifest), true);
});

test('isolated staging Worker manifest rejects an unexpected service binding', () => {
  const unsafe = structuredClone(manifest);
  unsafe.env.staging.services = [{ binding: 'API', service: 'some-service' }];
  assert.throws(() => assertIsolatedManifest(unsafe), /services bindings are not allowed/);
});

test('isolated staging Worker manifest rejects a changed D1 target', () => {
  const unsafe = structuredClone(manifest);
  unsafe.env.staging.d1_databases[0].database_id = 'not-the-approved-database';
  assert.throws(() => assertIsolatedManifest(unsafe), /D1 binding is not the approved isolated target/);
});
