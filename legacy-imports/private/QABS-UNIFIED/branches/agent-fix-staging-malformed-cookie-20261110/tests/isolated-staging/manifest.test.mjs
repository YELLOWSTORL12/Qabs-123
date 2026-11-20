import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import worker, { diagnosticPayload } from '../../workers/isolated-staging/entrypoint.mjs';
import { assertIsolatedManifest, assertIsolatedRuntime, EXPECTED_D1_UUID, EXPECTED_R2_BUCKET } from '../../workers/isolated-staging/manifest-guard.mjs';

const root = path.resolve(import.meta.dirname, '../../workers/isolated-staging');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'wrangler.json'), 'utf8'));
const runtime = {
  DB: {}, ARTIFACTS: {}, QABS_STAGING_ENV: 'staging',
  QABS_STAGING_D1_UUID: EXPECTED_D1_UUID,
  QABS_STAGING_D1_NAME: 'qabs-isolated-staging-db-20261110',
  QABS_STAGING_R2_BUCKET: EXPECTED_R2_BUCKET
};

const throwsGuard = (fn) => assert.throws(fn, /isolated-staging guard/);

test('accepts only the isolated staging manifest and exact binding allowlist', () => {
  assert.equal(assertIsolatedManifest(manifest), true);
  assert.deepEqual(Object.keys(manifest.env), ['staging']);
  assert.equal('routes' in manifest, false);
  assert.equal('services' in manifest, false);
  assert.equal('queues' in manifest, false);
  assert.equal('kv_namespaces' in manifest, false);
  assert.equal('secrets' in manifest, false);
  assert.equal(manifest.env.staging.d1_databases.length, 1);
  assert.equal(manifest.env.staging.r2_buckets.length, 1);
});

test('rejects production environments, fallback references, routes and service bindings', () => {
  for (const mutate of [
    (m) => { m.env.production = m.env.staging; },
    (m) => { m.env.staging.name = 'qabs-production-worker'; },
    (m) => { m.env.staging.routes = ['example.invalid/*']; },
    (m) => { m.env.staging.services = [{ binding: 'PROD', service: 'prod-worker' }]; },
    (m) => { m.env.staging.kv_namespaces = [{ binding: 'KV', id: 'x' }]; },
    (m) => { m.env.staging.vars.QABS_FALLBACK = 'production'; }
  ]) {
    const copy = structuredClone(manifest);
    mutate(copy);
    throwsGuard(() => assertIsolatedManifest(copy));
  }
});

test('rejects wrong or extra D1/R2 bindings', () => {
  const wrongD1 = structuredClone(manifest);
  wrongD1.env.staging.d1_databases[0].database_id = 'not-approved';
  throwsGuard(() => assertIsolatedManifest(wrongD1));
  const extraD1 = structuredClone(manifest);
  extraD1.env.staging.d1_databases.push({ binding: 'OTHER', database_id: EXPECTED_D1_UUID, database_name: 'qabs-isolated-staging-db-20261110' });
  throwsGuard(() => assertIsolatedManifest(extraD1));
  const wrongR2 = structuredClone(manifest);
  wrongR2.env.staging.r2_buckets[0].bucket_name = 'production-bucket';
  throwsGuard(() => assertIsolatedManifest(wrongR2));
});

test('runtime guard fails closed on production, missing, conflicting and secret-like bindings', () => {
  assert.equal(assertIsolatedRuntime(runtime), true);
  for (const mutate of [
    (e) => { e.ENVIRONMENT = 'production'; },
    (e) => { delete e.DB; },
    (e) => { e.QABS_STAGING_D1_UUID = 'wrong'; },
    (e) => { e.PROD_DB = {}; },
    (e) => { e.API_TOKEN = 'must-not-be-read'; }
  ]) {
    const copy = { ...runtime };
    mutate(copy);
    throwsGuard(() => assertIsolatedRuntime(copy));
  }
});

test('health and diagnostic contract reads no SQL rows or R2 bytes', async () => {
  let touched = false;
  const throwingBinding = new Proxy({}, { get() { touched = true; throw new Error('binding method must not be called'); } });
  const env = { ...runtime, DB: throwingBinding, ARTIFACTS: throwingBinding };
  for (const pathname of ['/health', '/diagnostic']) {
    const response = await worker.fetch(new Request(`https://isolated.invalid${pathname}`), env);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.data, 'not-read');
    assert.equal(body.secrets, 'not-read');
  }
  assert.equal(touched, false);
  assert.deepEqual(diagnosticPayload().routes, 'none');
});

test('source contains no SQL/R2 data access or outbound provider call', () => {
  const source = fs.readFileSync(path.join(root, 'entrypoint.mjs'), 'utf8');
  assert.doesNotMatch(source, /\b(?:DB|ARTIFACTS)\s*\.\s*(?:prepare|exec|put|get|list|head|delete)\s*\(/);
  assert.doesNotMatch(source, /\bfetch\s*\(\s*['"`]/);
});


test('rejects undeclared routes, root bindings, extra binding kinds and preview targets', () => {
  for (const mutate of [
    (m) => { m.route = 'example.invalid/*'; },
    (m) => { m.env.staging.route = 'example.invalid/*'; },
    (m) => { m.d1_databases = [{ binding: 'OTHER', database_id: 'other', database_name: 'other' }]; },
    (m) => { m.r2_buckets = [{ binding: 'OTHER', bucket_name: 'other' }]; },
    (m) => { m.env.staging.hyperdrive = [{ binding: 'OTHER', id: 'other' }]; },
    (m) => { m.env.staging.d1_databases[0].preview_database_id = 'other'; },
    (m) => { m.env.staging.r2_buckets[0].preview_bucket_name = 'other'; },
    (m) => { m.main = '../other/entrypoint.mjs'; }
  ]) {
    const copy = structuredClone(manifest);
    mutate(copy);
    throwsGuard(() => assertIsolatedManifest(copy));
  }
});
