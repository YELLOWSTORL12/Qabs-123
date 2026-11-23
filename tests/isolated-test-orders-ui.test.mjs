import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/entrypoint.mjs';
import {TEST_ORDERS_BODY,TEST_ORDERS_SCRIPT} from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/test-orders-ui.mjs';
import {EXPECTED_D1_UUID,EXPECTED_D1_NAME,EXPECTED_R2_BUCKET} from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/manifest-guard.mjs';
// Guard tests use a stubbed DB, not actual Cloudflare bindings or a real session.
const db={prepare(sql){return {bind(){return this},async run(){return {}},async all(){return{results:[{role:'customer'}]}},async first(){return sql.includes('FROM staging_sessions')?{id:'user-test',email:'test@example.invalid',role:'customer'}:null}}}};
const env={DB:db,ARTIFACTS:{},QABS_STAGING_ENV:'staging',QABS_STAGING_D1_UUID:EXPECTED_D1_UUID,QABS_STAGING_D1_NAME:EXPECTED_D1_NAME,QABS_STAGING_R2_BUCKET:EXPECTED_R2_BUCKET};
test('isolated test-order page requires staging guard and a session',async()=>{
 const url='https://isolated.example.test/workspace/test-orders';
 const denied=await worker.fetch(new Request(url),env);assert.equal(denied.status,302);assert.equal(denied.headers.get('location'),'/login?portal=workspace');
 const blocked=await worker.fetch(new Request(url),{...env,QABS_STAGING_ENV:'production'});assert.equal(blocked.status,500);
 const ok=await worker.fetch(new Request(url,{headers:{cookie:'qabs_staging_session=synthetic'}}),env);assert.equal(ok.status,200);const body=await ok.text();assert.match(body,/إنشاء طلب تجريبي داخلي/);assert.match(body,/لا يحدث دفع أو شحن أو حجز مخزون/);assert.match(ok.headers.get('content-security-policy'),/default-src 'none'/);
});
test('isolated test UI uses same-origin APIs, explicit confirmation and safe rendering',()=>{
 assert.match(TEST_ORDERS_SCRIPT,/\/api\/platform\/stores/);assert.match(TEST_ORDERS_SCRIPT,/\/test-orders/);assert.match(TEST_ORDERS_SCRIPT,/order_kind!=='internal_test'/);
 assert.match(TEST_ORDERS_SCRIPT,/idempotency-key/);assert.match(TEST_ORDERS_SCRIPT,/confirm:true/);assert.match(TEST_ORDERS_SCRIPT,/textContent/);assert.doesNotMatch(TEST_ORDERS_SCRIPT,/innerHTML|outerHTML|insertAdjacentHTML/);
 assert.match(TEST_ORDERS_BODY,/لا تستخدم بيانات عملاء حقيقية/);
});
