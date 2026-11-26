import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { assertIsolatedManifest } from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/manifest-guard.mjs';

const configPath = new URL('../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/wrangler.jsonc', import.meta.url);

test('legacy single-D1 Wrangler config is rejected while the active TOML profile uses split D1 bindings', async () => {
  const legacyText = await readFile(new URL('../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/wrangler.jsonc', import.meta.url), 'utf8');
  const legacyManifest = JSON.parse(legacyText);
  assert.throws(() => assertIsolatedManifest(legacyManifest), /split staging vars mismatch/);

  const legacy = legacyManifest.env.staging;
  assert.equal(legacyManifest.name, 'qabs-isolated-staging-worker');
  assert.equal(legacy.name, 'qabs-isolated-staging-worker-staging');
  assert.equal(legacy.vars.QABS_STAGING_ENV, 'staging');
  assert.equal(legacy.vars.QABS_STAGING_D1_UUID, 'bee3d2a1-def7-4e71-857e-3c21e42f809d');
  assert.equal(legacy.d1_databases.length, 1);
  assert.equal(legacy.d1_databases[0].binding, 'DB');
  assert.equal(legacy.d1_databases[0].database_id, 'bee3d2a1-def7-4e71-857e-3c21e42f809d');
  assert.equal(legacy.r2_buckets[0].bucket_name, 'qabs-services-documents-phase2-test-20261124');

  const activeText = await readFile(configPath, 'utf8');
  for (const expected of [
    'QABS_STAGING_AUTH_D1_UUID = "e1e71a81-32d6-43fb-9259-9fcaceeeda5f"',
    'QABS_STAGING_SERVICES_D1_UUID = "e1e71a81-32d6-43fb-9259-9fcaceeeda5f"',
    'QABS_STAGING_STORES_D1_UUID = "c86a5127-8feb-41e9-8cd1-911ce75919a5"',
    'binding = "AUTH_DB"',
    'binding = "SERVICES_DB"',
    'binding = "STORES_DB"',
    'database_name = "qabs-isolated-staging-stores-db-20261126"',
    'bucket_name = "qabs-services-documents-phase2-test-20261124"'
  ]) assert.ok(activeText.includes(expected), `missing split Wrangler config value: ${expected}`);
  assert.doesNotMatch(activeText, /QABS_STAGING_D1_UUID|binding = "DB"/);
  assert.doesNotMatch(activeText, /routes\\s*=|queues\\s*=|kv_namespaces\\s*=|secrets\\s*=/i);
  assert.doesNotMatch(activeText, /production|\\bprod\\b|\\blive\\b|fallback/i);
});

test('isolated Wrangler manifest rejects production-like worker names and extra bindings', () => {
  const base = {
    name: 'qabs-isolated-staging-worker',
    main: './entrypoint.mjs',
    compatibility_date: '2026-11-23',
    workers_dev: true,
    env: {
      staging: {
        name: 'qabs-isolated-staging-worker-staging',
        vars: {
          QABS_STAGING_ENV: 'staging',
          QABS_STAGING_D1_UUID: 'bee3d2a1-def7-4e71-857e-3c21e42f809d',
          QABS_STAGING_D1_NAME: 'qabs-isolated-staging-db-20261110',
          QABS_STAGING_DOCUMENTS_R2_BUCKET: 'qabs-services-documents-phase2-test-20261124'
        },
        d1_databases: [{ binding: 'DB', database_id: 'bee3d2a1-def7-4e71-857e-3c21e42f809d', database_name: 'qabs-isolated-staging-db-20261110' }],
        r2_buckets: [{ binding: 'DOCUMENTS_R2', bucket_name: 'qabs-services-documents-phase2-test-20261124' }]
      }
    }
  };
  assert.throws(() => assertIsolatedManifest({ ...base, name: 'qabs-production' }), /worker name is not the isolated worker/);
  assert.throws(() => assertIsolatedManifest({ ...base, services: [] }), /unexpected key services/);
});

test('documents binding rejects the former artifacts bucket and absent document storage', async () => {
  const {assertLegacyUnitRuntime: assertIsolatedRuntime, EXPECTED_D1_UUID, EXPECTED_D1_NAME, EXPECTED_R2_BUCKET} = await import('../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/manifest-guard.mjs');
  const service={fetch:async()=>new Response('disabled',{status:503})};
  const env={DB:{},DOCUMENTS_R2:{},QABS_STAGING_ENV:'staging',QABS_STAGING_D1_UUID:EXPECTED_D1_UUID,QABS_STAGING_D1_NAME:EXPECTED_D1_NAME,QABS_STAGING_DOCUMENTS_R2_BUCKET:EXPECTED_R2_BUCKET,RECOVERED_FORMATION:service,RECOVERED_DASHBOARD:service,RECOVERED_COMMERCE:service};
  assert.equal(assertIsolatedRuntime(env),true);
  assert.throws(()=>assertIsolatedRuntime({...env,QABS_STAGING_DOCUMENTS_R2_BUCKET:'qabs-isolated-staging-artifacts-20261110'}),/runtime R2 bucket mismatch/);
  assert.throws(()=>assertIsolatedRuntime({...env,DOCUMENTS_R2:undefined}),/bindings are both required/);
  const {DOCUMENTS_R2,...withoutDocs}=env;
  assert.throws(()=>assertIsolatedRuntime({...withoutDocs,ARTIFACTS:{}}),/unexpected runtime binding/);
});
