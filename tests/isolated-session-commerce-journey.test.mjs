import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/entrypoint.mjs';
import {hashPassword} from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/auth.mjs';
import {EXPECTED_D1_UUID,EXPECTED_D1_NAME,EXPECTED_R2_BUCKET} from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/manifest-guard.mjs';
let DatabaseSync; try { ({DatabaseSync}=await import('node:sqlite')); } catch {}
function adapter(sql) {
 return {prepare(query){let args=[];const stmt={bind(...x){args=x;return stmt},async run(){return {meta:{changes:Number(sql.prepare(query).run(...args).changes)}}},async first(){return sql.prepare(query).get(...args)||null},async all(){return {results:sql.prepare(query).all(...args)}},syncRun(){return {meta:{changes:Number(sql.prepare(query).run(...args).changes)}}}};return stmt},async batch(statements){sql.exec('BEGIN');try{const r=statements.map(s=>s.syncRun());sql.exec('COMMIT');return r}catch(e){sql.exec('ROLLBACK');throw e}}};
}
// Real Worker/auth code and synthetic cookies against in-memory SQLite adapted to D1.
// No live D1, browser, Cloudflare runtime, external messages, payments or storefront.
test('real session code protects the isolated store and test-order journey', {skip:!DatabaseSync}, async () => {
 const sql=new DatabaseSync(':memory:'); sql.exec('PRAGMA foreign_keys=ON');
 const db=adapter(sql);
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

// Schema definitions match the inspected legacy staging tables; all rows are synthetic.
// Existing admin text is intentionally not converted to an administrative grant.
test('legacy staging data remains intact and old role text cannot escalate privileges', {skip:!DatabaseSync}, async () => {
 const sql=new DatabaseSync(':memory:'); sql.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE staging_users(id TEXT PRIMARY KEY,email TEXT NOT NULL UNIQUE,password_hash TEXT NOT NULL,role TEXT NOT NULL DEFAULT 'customer',created_at TEXT NOT NULL);
 CREATE TABLE staging_tenants(id TEXT PRIMARY KEY,name TEXT NOT NULL,created_at TEXT NOT NULL);
 CREATE TABLE staging_tenant_members(tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE,user_id TEXT NOT NULL REFERENCES staging_users(id) ON DELETE CASCADE,role TEXT NOT NULL DEFAULT 'owner',created_at TEXT NOT NULL,PRIMARY KEY(tenant_id,user_id),UNIQUE(user_id));
 CREATE TABLE staging_stores(id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL REFERENCES staging_tenants(id) ON DELETE CASCADE,name TEXT NOT NULL,slug TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'draft',created_at TEXT NOT NULL,UNIQUE(tenant_id,slug));`);
 const pass='synthetic-only-1234';
 try {
  sql.prepare('INSERT INTO staging_users VALUES (?,?,?,?,?)').run('old-user','old@example.invalid',await hashPassword(pass),'admin','2026-01-01');
  sql.exec("INSERT INTO staging_tenants VALUES ('old-tenant','Synthetic workspace','2026-01-01'); INSERT INTO staging_tenant_members VALUES ('old-tenant','old-user','owner','2026-01-01'); INSERT INTO staging_stores VALUES ('old-store','old-tenant','Preserved draft','preserved-draft','draft','2026-01-01');");
  const env={DB:adapter(sql),ARTIFACTS:{},QABS_STAGING_ENV:'staging',QABS_STAGING_D1_UUID:EXPECTED_D1_UUID,QABS_STAGING_D1_NAME:EXPECTED_D1_NAME,QABS_STAGING_R2_BUCKET:EXPECTED_R2_BUCKET};
  const origin='https://isolated.example.test';
  const login=await worker.fetch(new Request(origin+'/api/auth/login',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({email:'old@example.invalid',password:pass})}),env);
  assert.equal(login.status,200);const user=(await login.json()).user;assert.equal(user.role,'customer');assert.deepEqual(user.roles,['customer']);
  const cookie=login.headers.get('set-cookie').split(';')[0];
  const list=await worker.fetch(new Request(origin+'/api/native-commerce/stores',{headers:{cookie}}),env);assert.equal(list.status,200);const stores=(await list.json()).stores;assert.equal(stores.length,1);assert.equal(stores[0].id,'old-store');assert.equal(stores[0].name,'Preserved draft');
  assert.equal(sql.prepare("SELECT role FROM staging_users WHERE id='old-user'").get().role,'admin');
  assert.deepEqual(sql.prepare("SELECT role FROM staging_user_role_grants WHERE user_id='old-user' AND revoked_at IS NULL").all().map(x=>x.role),['customer']);
 } finally {sql.close();}
});
