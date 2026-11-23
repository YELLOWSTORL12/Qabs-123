import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, readFile, writeFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
let DatabaseSync;try {({DatabaseSync}=await import('node:sqlite'));}catch{}
// Synthetic SQLite harness; auth is stubbed. This does not verify live D1,
// real cookies, a deployed route, storefront publishing or payment.
test('store and variant creates are authorized, retry-safe and atomic', {skip:!DatabaseSync}, async()=>{
 const dir=await mkdtemp(join(tmpdir(),'qabs-create-'));
 const source=new URL('../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/native-store-commerce.mjs',import.meta.url);
 await writeFile(join(dir,'native-store-commerce.mjs'),await readFile(source));
 await writeFile(join(dir,'auth.mjs'),"export async function currentUser(db,req){return db.users[req.headers.get('x-test-user')] || null}\n");
 await writeFile(join(dir,'platform.mjs'),"export async function ensureSchema(){}; export async function tenantFor(db,user){return {tenant_id:user.tenant,role:user.role}}; export async function audit(){}\n");
 const {nativeStoreCommerceRoute:route}=await import(pathToFileURL(join(dir,'native-store-commerce.mjs')));
 const sql=new DatabaseSync(':memory:');sql.exec("PRAGMA foreign_keys=ON; CREATE TABLE staging_tenants(id TEXT PRIMARY KEY); CREATE TABLE staging_users(id TEXT PRIMARY KEY); CREATE TABLE staging_stores(id TEXT PRIMARY KEY,tenant_id TEXT,name TEXT,slug TEXT,status TEXT,created_at TEXT); INSERT INTO staging_tenants VALUES ('t1'),('t2'); INSERT INTO staging_users VALUES ('u1'),('u2'),('viewer'),('admin'); INSERT INTO staging_stores VALUES ('s1','t1','A','a','draft','2026'),('s2','t1','B','b','draft','2026'),('s3','t2','C','c','draft','2026');");
 const db={users:{u1:{id:'u1',tenant:'t1',role:'owner'},u2:{id:'u2',tenant:'t2',role:'owner'},viewer:{id:'viewer',tenant:'t1',role:'viewer'},admin:{id:'admin',tenant:'t1',role:'admin'}},prepare(query){let args=[];const stmt={bind(...x){args=x;return stmt},async run(){return{meta:{changes:Number(sql.prepare(query).run(...args).changes)}}},async first(){return sql.prepare(query).get(...args)||null},async all(){return{results:sql.prepare(query).all(...args)}},syncRun(){return{meta:{changes:Number(sql.prepare(query).run(...args).changes)}}}};return stmt},async batch(statements){sql.exec('BEGIN');try{const results=statements.map(s=>s.syncRun());sql.exec('COMMIT');return results}catch(e){sql.exec('ROLLBACK');throw e}}};
 async function call(store,resource,method='GET',body,user='u1',key='key-1') {const url=new URL(`https://preview.example.test/api/native-commerce/stores/${store}/${resource}`);const req=new Request(url,{method,headers:{origin:url.origin,'content-type':'application/json','x-test-user':user,'idempotency-key':key},...(body!==undefined?{body:JSON.stringify(body)}:{})});const r=await route(req,{DB:db},url);return {status:r.status,body:await r.json()};}
 async function createStore(body,key,user='u1',origin='https://preview.example.test'){
  const url=new URL('https://preview.example.test/api/native-commerce/stores');const req=new Request(url,{method:'POST',headers:{origin,'content-type':'application/json','x-test-user':user,'idempotency-key':key},body:JSON.stringify(body)});const r=await route(req,{DB:db},url);return {status:r.status,body:await r.json()};
 }
 try {
  sql.exec('CREATE UNIQUE INDEX test_store_slug ON staging_stores(tenant_id,slug);');
  const base={name:'Sample Store',slug:'sample-store'};
  assert.equal((await createStore(base,'','u1')).status,400);
  assert.equal((await createStore(base,'new','viewer')).status,403);
  assert.equal((await createStore(base,'new','u1','https://evil.example')).status,403);
  assert.equal((await createStore({...base,publish:true},'bad')).status,400);
  const made=await createStore(base,'create-1');assert.equal(made.status,201);assert.equal(made.body.store.status,'draft');assert.equal(made.body.publicationEnabled,false);assert.equal(made.body.paymentsEnabled,false);const sid=made.body.store.id;
  const replay=await createStore(base,'create-1');assert.equal(replay.status,200);assert.equal(replay.body.store.id,sid);
  assert.equal((await createStore({...base,name:'Different'},'create-1')).status,409);
  assert.equal((await createStore(base,'create-1','admin')).status,409);
  assert.equal((await createStore(base,'create-2')).body.error,'STORE_SLUG_EXISTS');
  const simultaneous=await Promise.all(Array.from({length:5},()=>createStore({name:'Parallel',slug:'parallel-store'},'parallel')));assert.deepEqual(simultaneous.map(r=>r.status).sort(),[200,200,200,200,201]);assert.equal(new Set(simultaneous.map(r=>r.body.store.id)).size,1);
  const foreign=await createStore(base,'create-1','u2');assert.equal(foreign.status,201);
  sql.exec("CREATE TRIGGER store_audit_block BEFORE INSERT ON native_store_audit_events WHEN NEW.action='store.created' BEGIN SELECT RAISE(ABORT,'audit unavailable'); END;");
  assert.equal((await createStore({name:'Rollback',slug:'rollback-store'},'rollback')).status,500);assert.equal(sql.prepare("SELECT count(*) n FROM staging_stores WHERE slug='rollback-store'").get().n,0);assert.equal(sql.prepare("SELECT count(*) n FROM native_store_attempts WHERE attempt_key='rollback'").get().n,0);sql.exec('DROP TRIGGER store_audit_block;');
  const product=await call(sid,'products','POST',{title:'Item'},'u1','prod-key');assert.equal(product.status,201);const pid=product.body.product.id;
  const v={product_id:pid,sku:'sku-1',price_cents:250,currency:'USD'};
  assert.equal((await call(sid,'variants','POST',v,'u1','')).status,400);
  assert.equal((await call(sid,'variants','POST',v,'viewer','variant')).status,403);
  const madeV=await call(sid,'variants','POST',v,'u1','variant');assert.equal(madeV.status,201);
  const retryV=await call(sid,'variants','POST',v,'u1','variant');assert.equal(retryV.status,200);assert.equal(retryV.body.variant.id,madeV.body.variant.id);
  assert.equal((await call(sid,'variants','POST',{...v,price_cents:251},'u1','variant')).status,409);
  assert.equal((await call(sid,'variants','POST',v,'admin','variant')).status,409);
  assert.equal((await call('s2','variants','POST',v,'u1','variant')).status,409);
  assert.equal((await call('s2','variants','POST',v,'u1','other')).status,404);
  assert.equal((await call(sid,'variants','POST',v,'u1','sku-other')).body.error,'SKU_EXISTS');
  const parallelV=await Promise.all(Array.from({length:5},()=>call(sid,'variants','POST',{...v,sku:'sku-parallel'},'u1','parallel-v')));assert.deepEqual(parallelV.map(r=>r.status).sort(),[200,200,200,200,201]);assert.equal(new Set(parallelV.map(r=>r.body.variant.id)).size,1);
  const testOrder=await call(sid,'test-orders','POST',{confirm:true,items:[{variant_id:madeV.body.variant.id,quantity:2}]},'u1','journey-order');assert.equal(testOrder.status,201);assert.equal(testOrder.body.order.total_cents,500);assert.equal(testOrder.body.order.order_kind,'internal_test');assert.equal(testOrder.body.paymentsEnabled,false);
  const journeyDetail=await call(sid,`orders/${testOrder.body.order.id}`);assert.equal(journeyDetail.status,200);assert.equal(journeyDetail.body.items[0].title_snapshot,'Item');assert.equal(journeyDetail.body.items[0].quantity,2);
  assert.equal((await call('s2',`orders/${testOrder.body.order.id}`)).status,404);
  sql.exec("CREATE TRIGGER variant_create_audit_block BEFORE INSERT ON native_store_audit_events WHEN NEW.action='variant.created' BEGIN SELECT RAISE(ABORT,'audit unavailable'); END;");
  assert.equal((await call(sid,'variants','POST',{...v,sku:'sku-rollback'},'u1','rollback-v')).status,500);assert.equal(sql.prepare("SELECT count(*) n FROM native_store_variants WHERE sku='sku-rollback'").get().n,0);assert.equal(sql.prepare("SELECT count(*) n FROM native_variant_attempts WHERE attempt_key='rollback-v'").get().n,0);
 }finally{sql.close();await rm(dir,{recursive:true,force:true});}
});
