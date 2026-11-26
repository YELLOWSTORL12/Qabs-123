import test from 'node:test';import assert from 'node:assert/strict';
import worker from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/entrypoint.mjs';
import {assertIsolatedRuntime,assertIsolatedManifest,EXPECTED_AUTH_UUID,EXPECTED_AUTH_NAME,EXPECTED_STORES_NAME,EXPECTED_R2_BUCKET} from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/manifest-guard.mjs';
const storesId='00000000-0000-4000-8000-000000000001';const service={fetch:async()=>new Response('disabled',{status:503})};
const vars={QABS_STAGING_ENV:'staging',QABS_STAGING_AUTH_D1_UUID:EXPECTED_AUTH_UUID,QABS_STAGING_SERVICES_D1_UUID:EXPECTED_AUTH_UUID,QABS_STAGING_AUTH_D1_NAME:EXPECTED_AUTH_NAME,QABS_STAGING_STORES_D1_UUID:storesId,QABS_STAGING_STORES_D1_NAME:EXPECTED_STORES_NAME,QABS_STAGING_DOCUMENTS_R2_BUCKET:EXPECTED_R2_BUCKET};
const env=()=>({...vars,AUTH_DB:{},SERVICES_DB:{},STORES_DB:{},DOCUMENTS_R2:{},RECOVERED_FORMATION:service,RECOVERED_DASHBOARD:service,RECOVERED_COMMERCE:service});
test('default runtime rejects the shared DB and incomplete or identical bindings',async()=>{
 assert.equal(assertIsolatedRuntime(env()),true);
 assert.throws(()=>assertIsolatedRuntime({...env(),DB:{}}),/unexpected runtime binding/);
 assert.throws(()=>assertIsolatedRuntime({...env(),STORES_DB:undefined}),/bindings are required/);
 const same=env();same.STORES_DB=same.AUTH_DB;assert.throws(()=>assertIsolatedRuntime(same),/must be separate/);
 assert.throws(()=>assertIsolatedRuntime({...env(),QABS_STAGING_STORES_D1_UUID:EXPECTED_AUTH_UUID}),/not isolated/);
 assert.equal((await worker.fetch(new Request('https://example.invalid/health'),{DB:{}})).status,500);
});
test('manifest binds matching D1 identifiers and rejects shared or legacy databases',()=>{
 const manifest={name:'qabs-isolated-staging-worker',main:'./entrypoint.mjs',compatibility_date:'2026-08-06',workers_dev:true,env:{staging:{name:'qabs-isolated-staging-worker-staging',vars:{...vars},d1_databases:[{binding:'AUTH_DB',database_id:EXPECTED_AUTH_UUID,database_name:EXPECTED_AUTH_NAME},{binding:'SERVICES_DB',database_id:EXPECTED_AUTH_UUID,database_name:EXPECTED_AUTH_NAME},{binding:'STORES_DB',database_id:storesId,database_name:EXPECTED_STORES_NAME}],r2_buckets:[{binding:'DOCUMENTS_R2',bucket_name:EXPECTED_R2_BUCKET}],services:[{type:'service',name:'RECOVERED_FORMATION',service:'qabs-recovered-formation-staging-20261110'},{type:'service',name:'RECOVERED_DASHBOARD',service:'qabs-recovered-dashboard-staging-20261110'},{type:'service',name:'RECOVERED_COMMERCE',service:'qabs-recovered-commerce-staging-20261110'}]}}};
 assert.equal(assertIsolatedManifest(manifest),true);const bad=structuredClone(manifest);bad.env.staging.d1_databases[2].database_id=EXPECTED_AUTH_UUID;assert.throws(()=>assertIsolatedManifest(bad),/D1 binding/);
});
