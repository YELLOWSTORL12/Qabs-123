import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/entrypoint.mjs';
import {EXPECTED_D1_UUID,EXPECTED_D1_NAME,EXPECTED_R2_BUCKET} from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/manifest-guard.mjs';
let DatabaseSync; try { ({DatabaseSync}=await import('node:sqlite')); } catch {}
// Real Worker/auth code and synthetic cookies against in-memory SQLite adapted to D1.
// No live D1, browser, Cloudflare runtime, external messages, payments or storefront.
test('real session code protects the isolated store and test-order journey', {skip:!DatabaseSync}, async () => {
 const sql=new DatabaseSync(':memory:'); sql.exec('PRAGMA foreign_keys=ON');
 const db={prepare(query){let args=[];const stmt={bind(...x){args=x;return stmt},async run(){return {meta:{changes:Number(sql.prepare(query).run(...args).changes)}}},async first(){return sql.prepare(query).get(...args)||null},async all(){return {results:sql.prepare(query).all(...args)}},syncRun(){return {meta:{changes:Number(sql.prepare(query).run(...args).changes)}}}};return stmt},async batch(statements){sql.exec('BEGIN');try{const r=statements.map(s=>s.syncRun());sql.exec('COMMIT');return r}catch(e){sql.exec('ROLLBACK');throw e}}};
 const env={DB:db,ARTIFACTS:{},QABS_STAGING_ENV:'staging',QABS_STAGING_D1_UUID:EXPECTED_D1_UUID,QABS_STAGING_D1_NAME:EXPECTED_D1_NAME,QABS_STAGING_R2_BUCKET:EXPECTED_R2_BUCKET};
 const origin='https://isolated.example.test';
 async function call(path,{method='GET',cookie,body,key,source=origin}={}){const headers={};if(method!=='GET')headers.origin=source;if(body!==undefined)headers['content-type']='application/json';if(cookie)headers.cookie=cookie;if(key)headers['idempotency-key']=key;const r=await worker.fetch(new Request(origin+path,{method,headers,...(body!==undefined?{body:JSON.stringify(body)}:{})}),env);const type=r.headers.get('content-type')||'';return {status:r.status,headers:r.headers,body:type.includes('application/json')?await r.json():null};}
 const password='synthetic-only-1234';
 try {
  assert.equal((await call('/api/native-commerce/stores')).status,401);
  assert.equal((await call('/api/auth/signup',{method:'POST',source:'https://attacker.example.test',body:{email:'a@example.invalid',password}})).status,403);
  async function signup(email){const r=await call('/api/auth/signup',{method:'POST',body:{email,password}});assert.equal(r.status,200);const c=r.headers.get('set-cookie');assert.match(c,/HttpOnly/);assert.match(c,/Secure/);assert.match(c,/SameSite=Lax/);assert.equal(r.body.user.role,'customer');return c.split(';')[0];}
  const a=await signup('a@example.invalid'), b=await signup('b@example.invalid');assert.notEqual(a,b);
  const store=await call('/api/native-commerce/stores',{method:'POST',cookie:a,key:'test-store-a',body:{name:'Synthetic A',slug:'synthetic-a'}});assert.equal(store.status,201);assert.equal(store.body.store.status,'draft');assert.equal(store.body.paymentsEnabled,false);assert.equal(store.body.publicationEnabled,false);const sid=store.body.store.id;
  const product=await call(`/api/native-commerce/stores/${sid}/products`,{method:'POST',cookie:a,key:'test-product-a',body:{title:'Synthetic item'}});assert.equal(product.status,201);const pid=product.body.product.id;
  const variant=await call(`/api/native-commerce/stores/${sid}/variants`,{method:'POST',cookie:a,key:'test-variant-a',body:{product_id:pid,sku:'TEST-A',price_cents:250,currency:'USD'}});assert.equal(variant.status,201);
  const order=await call(`/api/native-commerce/stores/${sid}/test-orders`,{method:'POST',cookie:a,key:'test-order-a',body:{confirm:true,items:[{variant_id:variant.body.variant.id,quantity:2}]}});assert.equal(order.status,201);assert.equal(order.body.order.total_cents,500);assert.equal(order.body.order.order_kind,'internal_test');assert.equal(order.body.paymentsEnabled,false);
  const oid=order.body.order.id;assert.equal((await call(`/api/native-commerce/stores/${sid}/orders/${oid}`,{cookie:a})).status,200);
  assert.equal((await call(`/api/native-commerce/stores/${sid}/products`,{cookie:b})).status,404);
  assert.equal((await call(`/api/native-commerce/stores/${sid}/orders/${oid}`,{cookie:b})).status,404);
  assert.equal((await call(`/api/native-commerce/stores/${sid}/products`,{method:'POST',cookie:b,key:'cross',body:{title:'Cross tenant'}})).status,404);
  assert.equal((await call(`/api/native-commerce/stores/${sid}/products`,{method:'POST',cookie:a,key:'csrf',source:'https://attacker.example.test',body:{title:'CSRF'}})).status,403);
  assert.equal((await call('/api/auth/logout',{method:'POST',cookie:a})).status,200);
  assert.equal((await call(`/api/native-commerce/stores/${sid}/products`,{cookie:a})).status,401);
  assert.equal((await call('/api/auth/login',{method:'POST',body:{email:'a@example.invalid',password:'incorrect-password'}})).status,401);
  const login=await call('/api/auth/login',{method:'POST',body:{email:'a@example.invalid',password}});assert.equal(login.status,200);const fresh=login.headers.get('set-cookie').split(';')[0];assert.notEqual(fresh,a);
  assert.equal((await call(`/api/native-commerce/stores/${sid}/orders/${oid}`,{cookie:fresh})).status,200);
  sql.exec('UPDATE staging_sessions SET expires_at=0');
  assert.equal((await call(`/api/native-commerce/stores/${sid}/products`,{cookie:fresh})).status,401);
 } finally {sql.close();}
});
