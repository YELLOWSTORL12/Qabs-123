import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, readFile, writeFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
let DatabaseSync;try {({DatabaseSync}=await import('node:sqlite'));}catch{}
// Synthetic SQLite harness; auth is stubbed. This does not verify live D1,
// real cookies, a deployed route, storefront publishing or payment.
test('product detail and updates remain store-scoped with atomic audit', {skip:!DatabaseSync}, async()=>{
 const dir=await mkdtemp(join(tmpdir(),'qabs-detail-'));
 const source=new URL('../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/native-store-commerce.mjs',import.meta.url);
 await writeFile(join(dir,'native-store-commerce.mjs'),await readFile(source));
 await writeFile(join(dir,'auth.mjs'),"export async function currentUser(db,req){return db.users[req.headers.get('x-test-user')] || null}\n");
 await writeFile(join(dir,'platform.mjs'),"export async function ensureSchema(){}; export async function tenantFor(db,user){return {tenant_id:user.tenant,role:user.role}}; export async function audit(){}\n");
 const {nativeStoreCommerceRoute:route}=await import(pathToFileURL(join(dir,'native-store-commerce.mjs')));
 const sql=new DatabaseSync(':memory:');sql.exec("PRAGMA foreign_keys=ON; CREATE TABLE staging_tenants(id TEXT PRIMARY KEY); CREATE TABLE staging_users(id TEXT PRIMARY KEY); CREATE TABLE staging_stores(id TEXT PRIMARY KEY,tenant_id TEXT,name TEXT,slug TEXT,status TEXT,created_at TEXT); INSERT INTO staging_tenants VALUES ('t1'),('t2'); INSERT INTO staging_users VALUES ('u1'),('u2'),('viewer'); INSERT INTO staging_stores VALUES ('s1','t1','A','a','draft','2026'),('s2','t1','B','b','draft','2026'),('s3','t2','C','c','draft','2026');");
 const db={users:{u1:{id:'u1',tenant:'t1',role:'owner'},u2:{id:'u2',tenant:'t2',role:'owner'},viewer:{id:'viewer',tenant:'t1',role:'viewer'}},prepare(query){let args=[];const stmt={bind(...x){args=x;return stmt},async run(){return{meta:{changes:Number(sql.prepare(query).run(...args).changes)}}},async first(){return sql.prepare(query).get(...args)||null},async all(){return{results:sql.prepare(query).all(...args)}},syncRun(){return{meta:{changes:Number(sql.prepare(query).run(...args).changes)}}}};return stmt},async batch(statements){sql.exec('BEGIN');try{const results=statements.map(s=>s.syncRun());sql.exec('COMMIT');return results}catch(e){sql.exec('ROLLBACK');throw e}}};
 async function call(store,resource,method='GET',body,user='u1',key='key-1') {const url=new URL(`https://preview.example.test/api/native-commerce/stores/${store}/${resource}`);const req=new Request(url,{method,headers:{origin:url.origin,'content-type':'application/json','x-test-user':user,'idempotency-key':key},...(body!==undefined?{body:JSON.stringify(body)}:{})});const r=await route(req,{DB:db},url);return {status:r.status,body:await r.json()};}
 try {
  const made=await call('s1','products','POST',{title:'One',description:'Original'});assert.equal(made.status,201);const id=made.body.product.id;
  const variant=await call('s1','variants','POST',{product_id:id,sku:'sku-1',price_cents:500,currency:'USD'});assert.equal(variant.status,201);
  const detail=await call('s1',`products/${id}`);assert.equal(detail.status,200);assert.equal(detail.body.product.description,'Original');assert.equal(detail.body.variants.length,1);
  assert.equal((await call('s2',`products/${id}`)).status,404);assert.equal((await call('s1',`products/${id}`,'GET',undefined,'u2')).status,404);
  assert.equal((await call('s1',`products/${id}/extra`)).status,404);
  assert.equal((await call('s2',`products/${id}`,'PATCH',{revision:1,title:'Stolen'})).status,404);
  assert.equal((await call('s1',`products/${id}`,'PATCH',{revision:1,title:'No access'},'viewer')).status,403);
  for(const bad of [{revision:1,title:'ok',status:'bad'},{revision:1,title:'x'.repeat(181)},{revision:1,description:'x'.repeat(5001)},{revision:'1',title:'bad'},{revision:1,ignored:'bad'},{revision:1}]) assert.equal((await call('s1',`products/${id}`,'PATCH',bad)).status,400);
  assert.equal(sql.prepare('SELECT revision FROM native_store_products WHERE id=?').get(id).revision,1);
  const results=await Promise.all([call('s1',`products/${id}`,'PATCH',{revision:1,title:'Changed A'}),call('s1',`products/${id}`,'PATCH',{revision:1,title:'Changed B'})]);
  assert.deepEqual(results.map(x=>x.status).sort(),[200,409]);assert.equal(sql.prepare("SELECT count(*) n FROM native_store_audit_events WHERE action='product.updated'").get().n,1);
  const vid=variant.body.variant.id;
  for(const bad of [{revision:1,sku:''},{revision:1,price_cents:-1},{revision:1,price_cents:'500'},{revision:1,currency:'XX'},{revision:1,extra:'x'},{revision:1}]) assert.equal((await call('s1',`variants/${vid}`,'PATCH',bad)).status,400);
  assert.equal((await call('s2',`variants/${vid}`,'PATCH',{revision:1,sku:'stolen'})).status,404);
  assert.equal((await call('s1',`variants/${vid}`,'PATCH',{revision:1,sku:'stolen'},'viewer')).status,403);
  const updatedVariant=await call('s1',`variants/${vid}`,'PATCH',{revision:1,sku:'sku-new',price_cents:725,currency:'sar'});assert.equal(updatedVariant.status,200);assert.equal(updatedVariant.body.variant.currency,'SAR');assert.equal(updatedVariant.body.variant.revision,2);
  assert.equal((await call('s1',`variants/${vid}`,'PATCH',{revision:1,price_cents:1})).status,409);
  const newVariant=await call('s1','variants','POST',{product_id:id,sku:'sku-2',price_cents:1,currency:'USD'},'u1','variant-2');assert.equal(newVariant.status,201);
  assert.equal((await call('s1',`variants/${vid}`,'PATCH',{revision:2,sku:'sku-2'})).status,409);
  assert.equal(sql.prepare("SELECT count(*) n FROM native_store_audit_events WHERE action='variant.updated'").get().n,1);
  sql.exec("CREATE TRIGGER variant_audit_block BEFORE INSERT ON native_store_audit_events WHEN NEW.action='variant.updated' BEGIN SELECT RAISE(ABORT,'audit unavailable'); END;");
  assert.equal((await call('s1',`variants/${vid}`,'PATCH',{revision:2,price_cents:999})).status,500);
  const safeVariant=sql.prepare('SELECT price_cents,revision FROM native_store_variants WHERE id=?').get(vid);assert.equal(safeVariant.price_cents,725);assert.equal(safeVariant.revision,2);
  sql.exec("CREATE TRIGGER audit_block BEFORE INSERT ON native_store_audit_events WHEN NEW.action='product.updated' BEGIN SELECT RAISE(ABORT,'audit unavailable'); END;");
  const blocked=await call('s1',`products/${id}`,'PATCH',{revision:2,title:'Must roll back'});assert.equal(blocked.status,500);
  const after=sql.prepare('SELECT title,revision FROM native_store_products WHERE id=?').get(id);assert.equal(after.revision,2);assert.notEqual(after.title,'Must roll back');
  assert.equal(sql.prepare("SELECT count(*) n FROM native_store_audit_events WHERE action='product.updated'").get().n,1);
 }finally{sql.close();await rm(dir,{recursive:true,force:true});}
});
