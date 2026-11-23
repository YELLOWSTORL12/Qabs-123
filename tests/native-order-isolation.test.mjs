import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, readFile, writeFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
let DatabaseSync;try {({DatabaseSync}=await import('node:sqlite'));}catch{}
// Synthetic SQLite harness; auth is stubbed. This does not verify live D1,
// real cookies, a deployed route, storefront publishing or payment.
test('order details and status changes are store-scoped and auditable', {skip:!DatabaseSync}, async()=>{
 const dir=await mkdtemp(join(tmpdir(),'qabs-order-'));
 const source=new URL('../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/native-store-commerce.mjs',import.meta.url);
 await writeFile(join(dir,'native-store-commerce.mjs'),await readFile(source));
 await writeFile(join(dir,'auth.mjs'),"export async function currentUser(db,req){return db.users[req.headers.get('x-test-user')] || null}\n");
 await writeFile(join(dir,'platform.mjs'),"export async function ensureSchema(){}; export async function tenantFor(db,user){return {tenant_id:user.tenant,role:user.role}}; export async function audit(){}\n");
 const {nativeStoreCommerceRoute:route}=await import(pathToFileURL(join(dir,'native-store-commerce.mjs')));
 const sql=new DatabaseSync(':memory:');sql.exec("PRAGMA foreign_keys=ON; CREATE TABLE staging_tenants(id TEXT PRIMARY KEY); CREATE TABLE staging_users(id TEXT PRIMARY KEY); CREATE TABLE staging_stores(id TEXT PRIMARY KEY,tenant_id TEXT,name TEXT,slug TEXT,status TEXT,created_at TEXT); INSERT INTO staging_tenants VALUES ('t1'),('t2'); INSERT INTO staging_users VALUES ('u1'),('u2'),('viewer'),('admin'); INSERT INTO staging_stores VALUES ('s1','t1','A','a','draft','2026'),('s2','t1','B','b','draft','2026'),('s3','t2','C','c','draft','2026');");
 const db={users:{u1:{id:'u1',tenant:'t1',role:'owner'},u2:{id:'u2',tenant:'t2',role:'owner'},viewer:{id:'viewer',tenant:'t1',role:'viewer'},admin:{id:'admin',tenant:'t1',role:'admin'}},prepare(query){let args=[];const stmt={bind(...x){args=x;return stmt},async run(){return{meta:{changes:Number(sql.prepare(query).run(...args).changes)}}},async first(){return sql.prepare(query).get(...args)||null},async all(){return{results:sql.prepare(query).all(...args)}},syncRun(){return{meta:{changes:Number(sql.prepare(query).run(...args).changes)}}}};return stmt},async batch(statements){sql.exec('BEGIN');try{const results=statements.map(s=>s.syncRun());sql.exec('COMMIT');return results}catch(e){sql.exec('ROLLBACK');throw e}}};
 async function call(store,resource,method='GET',body,user='u1',key='key-1') {const url=new URL(`https://preview.example.test/api/native-commerce/stores/${store}/${resource}`);const req=new Request(url,{method,headers:{origin:url.origin,'content-type':'application/json','x-test-user':user,'idempotency-key':key},...(body!==undefined?{body:JSON.stringify(body)}:{})});const r=await route(req,{DB:db},url);return {status:r.status,body:await r.json()};}
 try {
  const created=await call('s1','orders','POST',{total_cents:1200,currency:'USD'});assert.equal(created.status,201);const id=created.body.order.id;assert.equal(created.body.paymentsEnabled,false);
  assert.equal(created.body.itemsRecorded,false);assert.equal(created.body.shipmentActionPerformed,false);
  const retried=await call('s1','orders','POST',{total_cents:1200,currency:'usd'});assert.equal(retried.status,200);assert.equal(retried.body.order.id,id);
  assert.equal((await call('s1','orders','POST',{total_cents:999,currency:'USD'})).status,409);
  assert.equal((await call('s2','orders','POST',{total_cents:1200,currency:'USD'})).status,409);
  assert.equal((await call('s1','orders','POST',{total_cents:1200,currency:'USD'},'admin')).status,409);
  for(const bad of [{total_cents:null,currency:'USD'},{total_cents:'1200',currency:'USD'},{total_cents:1,currency:'X'},{total_cents:1,currency:'USD',paid:true}])assert.equal((await call('s1','orders','POST',bad,'u1','bad')).status,400);
  const simultaneous=await Promise.all(Array.from({length:5},()=>call('s1','orders','POST',{total_cents:10,currency:'USD'},'u1','parallel')));
  assert.deepEqual(simultaneous.map(r=>r.status).sort(),[200,200,200,200,201]);assert.equal(new Set(simultaneous.map(r=>r.body.order.id)).size,1);
  sql.exec("CREATE TRIGGER block_order_create_audit BEFORE INSERT ON native_store_audit_events WHEN NEW.action='order.created' BEGIN SELECT RAISE(ABORT,'audit unavailable'); END;");
  assert.equal((await call('s1','orders','POST',{total_cents:12,currency:'USD'},'u1','audit-fail')).status,500);
  assert.equal(sql.prepare("SELECT count(*) n FROM native_order_attempts WHERE attempt_key='audit-fail'").get().n,0);
  assert.equal(sql.prepare("SELECT count(*) n FROM native_store_orders WHERE total_cents=12").get().n,0);
  sql.exec('DROP TRIGGER block_order_create_audit;');
  assert.equal((await call('s1','orders','POST',{total_cents:12,currency:'USD'},'u1','audit-fail')).status,201);
  sql.prepare('INSERT INTO native_store_order_items(id,tenant_id,store_id,order_id,variant_id,title_snapshot,quantity,unit_price_cents) VALUES(?,?,?,?,?,?,?,?)').run('item-1','t1','s1',id,null,'Internal test item',2,600);
  const detail=await call('s1',`orders/${id}`);assert.equal(detail.status,200);assert.equal(detail.body.order.payment_status,'unpaid');assert.equal(detail.body.items.length,1);assert.equal(detail.body.paymentsEnabled,false);
  assert.equal((await call('s2',`orders/${id}`)).status,404);assert.equal((await call('s1',`orders/${id}`,'GET',undefined,'u2')).status,404);assert.equal((await call('s1',`orders/${id}/extra`)).status,404);
  assert.equal((await call('s2',`orders/${id}/status`,'PATCH',{revision:1,status:'processing',confirm:true})).status,404);
  assert.equal((await call('s1',`orders/${id}/status`,'PATCH',{revision:1,status:'processing',confirm:true},'viewer')).status,403);
  for(const bad of [{revision:1,status:'processing',confirm:false},{revision:'1',status:'processing',confirm:true},{revision:1,status:'paid',confirm:true},{revision:1,status:'processing',confirm:true,extra:'x'}])assert.equal((await call('s1',`orders/${id}/status`,'PATCH',bad)).status,400);
  assert.equal((await call('s1',`orders/${id}/status`,'PATCH',{revision:1,status:'fulfilled',confirm:true})).status,409);
  const results=await Promise.all([call('s1',`orders/${id}/status`,'PATCH',{revision:1,status:'processing',confirm:true}),call('s1',`orders/${id}/status`,'PATCH',{revision:1,status:'processing',confirm:true})]);
  assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);const ok=results.find(r=>r.status===200);assert.equal(ok.body.order.payment_status,'unpaid');assert.equal(ok.body.shipmentActionPerformed,false);assert.equal(ok.body.notificationsSent,false);
  assert.equal(sql.prepare("SELECT count(*) n FROM native_store_audit_events WHERE action='order.status.updated'").get().n,1);
  sql.exec("CREATE TRIGGER block_order_audit BEFORE INSERT ON native_store_audit_events WHEN NEW.action='order.status.updated' BEGIN SELECT RAISE(ABORT,'audit unavailable'); END;");
  assert.equal((await call('s1',`orders/${id}/status`,'PATCH',{revision:2,status:'fulfilled',confirm:true})).status,500);
  const unchanged=sql.prepare('SELECT status,revision,payment_status FROM native_store_orders WHERE id=?').get(id);assert.equal(unchanged.status,'processing');assert.equal(unchanged.revision,2);assert.equal(unchanged.payment_status,'unpaid');
  sql.exec('DROP TRIGGER block_order_audit;');const done=await call('s1',`orders/${id}/status`,'PATCH',{revision:2,status:'fulfilled',confirm:true});assert.equal(done.status,200);assert.equal(done.body.order.payment_status,'unpaid');assert.equal(done.body.shipmentActionPerformed,false);
  assert.equal((await call('s1',`orders/${id}/status`,'PATCH',{revision:3,status:'cancelled',confirm:true})).status,409);
 }finally{sql.close();await rm(dir,{recursive:true,force:true});}
});
