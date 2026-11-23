import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, readFile, writeFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
let DatabaseSync;try {({DatabaseSync}=await import('node:sqlite'));}catch{}
// Synthetic SQLite harness; auth is stubbed. This does not verify live D1,
// real cookies, a deployed route, storefront publishing or payment.
test('itemized internal test orders use store-owned price snapshots atomically', {skip:!DatabaseSync}, async()=>{
 const dir=await mkdtemp(join(tmpdir(),'qabs-test-order-'));
 const source=new URL('../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/native-store-commerce.mjs',import.meta.url);
 await writeFile(join(dir,'native-store-commerce.mjs'),await readFile(source));
 await writeFile(join(dir,'auth.mjs'),"export async function currentUser(db,req){return db.users[req.headers.get('x-test-user')] || null}\n");
 await writeFile(join(dir,'platform.mjs'),"export async function ensureSchema(){}; export async function tenantFor(db,user){return {tenant_id:user.tenant,role:user.role}}; export async function audit(){}\n");
 const {nativeStoreCommerceRoute:route}=await import(pathToFileURL(join(dir,'native-store-commerce.mjs')));
 const sql=new DatabaseSync(':memory:');sql.exec("PRAGMA foreign_keys=ON; CREATE TABLE staging_tenants(id TEXT PRIMARY KEY); CREATE TABLE staging_users(id TEXT PRIMARY KEY); CREATE TABLE staging_stores(id TEXT PRIMARY KEY,tenant_id TEXT,name TEXT,slug TEXT,status TEXT,created_at TEXT); INSERT INTO staging_tenants VALUES ('t1'),('t2'); INSERT INTO staging_users VALUES ('u1'),('u2'),('viewer'),('admin'); INSERT INTO staging_stores VALUES ('s1','t1','A','a','draft','2026'),('s2','t1','B','b','draft','2026'),('s3','t2','C','c','draft','2026');");
 const db={users:{u1:{id:'u1',tenant:'t1',role:'owner'},u2:{id:'u2',tenant:'t2',role:'owner'},viewer:{id:'viewer',tenant:'t1',role:'viewer'},admin:{id:'admin',tenant:'t1',role:'admin'}},prepare(query){let args=[];const stmt={bind(...x){args=x;return stmt},async run(){return{meta:{changes:Number(sql.prepare(query).run(...args).changes)}}},async first(){return sql.prepare(query).get(...args)||null},async all(){return{results:sql.prepare(query).all(...args)}},syncRun(){return{meta:{changes:Number(sql.prepare(query).run(...args).changes)}}}};return stmt},async batch(statements){sql.exec('BEGIN');try{const results=statements.map(s=>s.syncRun());sql.exec('COMMIT');return results}catch(e){sql.exec('ROLLBACK');throw e}}};
 async function call(store,resource,method='GET',body,user='u1',key='key-1') {const url=new URL(`https://preview.example.test/api/native-commerce/stores/${store}/${resource}`);const req=new Request(url,{method,headers:{origin:url.origin,'content-type':'application/json','x-test-user':user,'idempotency-key':key},...(body!==undefined?{body:JSON.stringify(body)}:{})});const r=await route(req,{DB:db},url);return {status:r.status,body:await r.json()};}
 try {
  const makeProduct=async(store,name,price,currency,key)=>{
   const product=await call(store,'products','POST',{title:name},'u1',`p-${key}`);assert.equal(product.status,201);
   const variant=await call(store,'variants','POST',{product_id:product.body.product.id,sku:`sku-${key}`,price_cents:price,currency},'u1',`v-${key}`);assert.equal(variant.status,201);return {product:product.body.product,variant:variant.body.variant};
  };
  const a=await makeProduct('s1','Item A',500,'USD','a'),b=await makeProduct('s1','Item B',1200,'USD','b'),foreign=await makeProduct('s2','Foreign',10,'USD','f'),other=await makeProduct('s1','Other currency',50,'SAR','o');
  const item=(v,n)=>({variant_id:v.variant.id,quantity:n}),payload={confirm:true,items:[item(b,1),item(a,2)]};
  for(const bad of [{confirm:false,items:payload.items},{confirm:true,items:[]},{confirm:true,items:[item(a,0)]},{confirm:true,items:[item(a,2),item(a,1)]},{confirm:true,items:[{...item(a,1),unit_price_cents:1}]}])assert.equal((await call('s1','test-orders','POST',bad,'u1','invalid')).status,400);
  assert.equal((await call('s1','test-orders','POST',{confirm:true,items:[item(foreign,1)]},'u1','foreign')).status,404);
  assert.equal((await call('s1','test-orders','POST',{confirm:true,items:[item(a,1),item(other,1)]},'u1','currency')).status,400);
  assert.equal((await call('s1','test-orders','POST',payload,'viewer','denied')).status,403);
  const created=await call('s1','test-orders','POST',payload,'u1','attempt');assert.equal(created.status,201);assert.equal(created.body.order.order_kind,'internal_test');assert.equal(created.body.order.total_cents,2200);assert.equal(created.body.order.payment_status,'unpaid');assert.equal(created.body.stockReserved,false);assert.equal(created.body.paymentsEnabled,false);assert.equal(created.body.shipmentActionPerformed,false);const id=created.body.order.id;
  const detail=await call('s1',`orders/${id}`);assert.equal(detail.status,200);assert.equal(detail.body.order.order_kind,'internal_test');assert.equal(detail.body.items.length,2);assert.equal(detail.body.items.reduce((n,i)=>n+i.quantity*i.unit_price_cents,0),2200);
  const list=await call('s1','orders');assert.equal(list.body.orders.find(o=>o.id===id).order_kind,'internal_test');assert.equal((await call('s2',`orders/${id}`)).status,404);
  const retry=await call('s1','test-orders','POST',{confirm:true,items:[item(a,2),item(b,1)]},'u1','attempt');assert.equal(retry.status,200);assert.equal(retry.body.order.id,id);
  assert.equal((await call('s1','test-orders','POST',{confirm:true,items:[item(a,1)]},'u1','attempt')).status,409);
  const parallel=await Promise.all(Array.from({length:5},()=>call('s1','test-orders','POST',{confirm:true,items:[item(a,1)]},'u1','parallel-test')));assert.deepEqual(parallel.map(r=>r.status).sort(),[200,200,200,200,201]);assert.equal(new Set(parallel.map(r=>r.body.order.id)).size,1);
  const before=sql.prepare('SELECT count(*) n FROM native_store_orders').get().n;
  sql.exec(`CREATE TRIGGER change_price_before_test BEFORE INSERT ON native_store_orders BEGIN UPDATE native_store_variants SET revision=revision+1,price_cents=price_cents+1 WHERE id='${a.variant.id}'; END;`);
  const changed=await call('s1','test-orders','POST',{confirm:true,items:[item(a,1)]},'u1','race');assert.equal(changed.status,409);assert.equal(changed.body.error,'TEST_ORDER_SNAPSHOT_CHANGED');assert.equal(sql.prepare('SELECT count(*) n FROM native_store_orders').get().n,before);assert.equal(sql.prepare('SELECT revision FROM native_store_variants WHERE id=?').get(a.variant.id).revision,1);assert.equal(sql.prepare("SELECT count(*) n FROM native_order_attempts WHERE attempt_key='race'").get().n,0);
  sql.exec('DROP TRIGGER change_price_before_test;');
  sql.exec("CREATE TRIGGER test_audit_block BEFORE INSERT ON native_store_audit_events WHEN NEW.action='order.test.created' BEGIN SELECT RAISE(ABORT,'audit unavailable'); END;");
  assert.equal((await call('s1','test-orders','POST',{confirm:true,items:[item(a,1)]},'u1','audit-fail')).status,500);assert.equal(sql.prepare('SELECT count(*) n FROM native_store_orders').get().n,before);assert.equal(sql.prepare("SELECT count(*) n FROM native_order_attempts WHERE attempt_key='audit-fail'").get().n,0);
 }finally{sql.close();await rm(dir,{recursive:true,force:true});}
});
