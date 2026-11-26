import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { assertIsolatedManifest } from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/manifest-guard.mjs';

const configPath = new URL('../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/wrangler.jsonc', import.meta.url);

test('legacy single-D1 Wrangler config is rejected by split manifest guard', async () => {
  const text = await readFile(configPath, 'utf8');
  const manifest = {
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
        d1_databases: [{
          binding: 'DB',
          database_id: 'bee3d2a1-def7-4e71-857e-3c21e42f809d',
          database_name: 'qabs-isolated-staging-db-20261110'
        }],
        r2_buckets: [{
          binding: 'DOCUMENTS_R2',
          bucket_name: 'qabs-services-documents-phase2-test-20261124'
        }],
        services: [{type:'service',name:'RECOVERED_FORMATION',service:'qabs-recovered-formation-staging-20261110'},{type:'service',name:'RECOVERED_DASHBOARD',service:'qabs-recovered-dashboard-staging-20261110'},{type:'service',name:'RECOVERED_COMMERCE',service:'qabs-recovered-commerce-staging-20261110'}]
      }
    }
  };
  assert.throws(() => assertIsolatedManifest(manifest), /split staging vars mismatch/);
  for (const expected of [
    'name = "qabs-isolated-staging-worker"',
    'name = "qabs-isolated-staging-worker-staging"',
    'QABS_STAGING_ENV = "staging"',
    'QABS_STAGING_D1_UUID = "bee3d2a1-def7-4e71-857e-3c21e42f809d"',
    'database_name = "qabs-isolated-staging-db-20261110"',
    'bucket_name = "qabs-services-documents-phase2-test-20261124"'
  ]) assert.ok(text.includes(expected), `missing Wrangler config value: ${expected}`);
  assert.doesNotMatch(text, /routes\s*=|queues\s*=|kv_namespaces\s*=|secrets\s*=/i);
  assert.doesNotMatch(text, /production|\bprod\b|\blive\b|fallback/i);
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
