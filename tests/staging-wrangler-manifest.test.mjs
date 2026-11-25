import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { assertIsolatedManifest } from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/manifest-guard.mjs';

const configPath = new URL('../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/wrangler.toml', import.meta.url);

test('isolated staging Wrangler config targets only the approved worker, D1 and R2 resources', async () => {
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
          QABS_STAGING_R2_BUCKET: 'qabs-isolated-staging-artifacts-20261110'
        },
        d1_databases: [{
          binding: 'DB',
          database_id: 'bee3d2a1-def7-4e71-857e-3c21e42f809d',
          database_name: 'qabs-isolated-staging-db-20261110'
        }],
        r2_buckets: [{
          binding: 'ARTIFACTS',
          bucket_name: 'qabs-isolated-staging-artifacts-20261110'
        }],
        services: [{type:'service',name:'RECOVERED_FORMATION',service:'qabs-recovered-formation-staging-20261110'},{type:'service',name:'RECOVERED_DASHBOARD',service:'qabs-recovered-dashboard-staging-20261110'},{type:'service',name:'RECOVERED_COMMERCE',service:'qabs-recovered-commerce-staging-20261110'}]
      }
    }
  };
  assert.equal(assertIsolatedManifest(manifest), true);
  for (const expected of [
    'name = "qabs-isolated-staging-worker"',
    'name = "qabs-isolated-staging-worker-staging"',
    'QABS_STAGING_ENV = "staging"',
    'QABS_STAGING_D1_UUID = "bee3d2a1-def7-4e71-857e-3c21e42f809d"',
    'database_name = "qabs-isolated-staging-db-20261110"',
    'bucket_name = "qabs-isolated-staging-artifacts-20261110"'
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
          QABS_STAGING_R2_BUCKET: 'qabs-isolated-staging-artifacts-20261110'
        },
        d1_databases: [{ binding: 'DB', database_id: 'bee3d2a1-def7-4e71-857e-3c21e42f809d', database_name: 'qabs-isolated-staging-db-20261110' }],
        r2_buckets: [{ binding: 'ARTIFACTS', bucket_name: 'qabs-isolated-staging-artifacts-20261110' }]
      }
    }
  };
  assert.throws(() => assertIsolatedManifest({ ...base, name: 'qabs-production' }), /worker name is not the isolated worker/);
  assert.throws(() => assertIsolatedManifest({ ...base, services: [] }), /unexpected key services/);
});
