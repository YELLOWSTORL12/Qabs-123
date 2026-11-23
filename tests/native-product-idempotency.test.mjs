import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// SQLite-backed behavior tests; Node 20 CI skips because node:sqlite needs Node 22+.
const hasSqlite = Number(process.versions.node.split('.')[0]) >= 22;
test('isolated product attempts are store, actor and payload bound, atomic and retry safe', {skip: !hasSqlite}, async () => {
  const { DatabaseSync } = await import('node:sqlite');
  const dir=await mkdtemp(join(tmpdir(),'qabs-product-'));
  const path=new URL('../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/native-store-commerce.mjs', import.meta.url);
  await writeFile(join(dir,'native-store-commerce.mjs'),await readFile(path));
  await writeFile(join(dir,'auth.mjs'),"export async function currentUser(db,req){return db.users[req.headers.get('x-test-user')] || null}\n");
  await writeFile(join(dir,'platform.mjs'),"export async function ensureSchema(){}; export async function tenantFor(db,user){return {tenant_id:user.tenant,role:user.role}}; export async function audit(){}\n");
  const {nativeStoreCommerceRoute}=await import(pathToFileURL(join(dir,'native-store-commerce.mjs')));
  const sql=new DatabaseSync(':memory:'); sql.exec('PRAGMA foreign_keys=ON; CREATE TABLE staging_tenants(id TEXT PRIMARY KEY); CREATE TABLE staging_users(id TEXT PRIMARY KEY); CREATE TABLE staging_stores(id TEXT PRIMARY KEY,tenant_id TEXT,name TEXT,slug TEXT,status TEXT,created_at TEXT); INSERT INTO staging_tenants VALUES (\'t1\'),(\'t2\'); INSERT INTO staging_users VALUES (\'u1\'),(\'u2\'),(\'u3\'); INSERT INTO staging_stores VALUES (\'s1\',\'t1\',\'A\',\'a\',\'draft\',\'2026\'),(\'s2\',\'t1\',\'B\',\'b\',\'draft\',\'2026\'),(\'s3\',\'t2\',\'C\',\'c\',\'draft\',\'2026\');');
  const db={users:{u1:{id:'u1',tenant:'t1',role:'owner'},u2:{id:'u2',tenant:'t1',role:'admin'},u3:{id:'u3',tenant:'t2',role:'owner'}},prepare(query){let args=[];const obj={bind(...x){args=x;return obj},async run(){return {meta:{changes:Number(sql.prepare(query).run(...args).changes)}}},async first(){return sql.prepare(query).get(...args)||null},async all(){return {results:sql.prepare(query).all(...args)}},syncRun(){return sql.prepare(query).run(...args)}};return obj},async batch(statements){sql.exec('BEGIN');try{for(const x of statements)x.syncRun();sql.exec('COMMIT')}catch(e){sql.exec('ROLLBACK');throw e}}};
  async function post(store,key,body,user='u1') {const url=new URL('https://preview.qabs1.store/api/native-commerce/stores/'+store+'/products');const req=new Request(url,{method:'POST',headers:{origin:url.origin,'content-type':'application/json','x-test-user':user,'idempotency-key':key},body:JSON.stringify(body)});const response=await nativeStoreCommerceRoute(req,{DB:db},url);return {status:response.status,body:await response.json()};}
  try {
    const a=await post('s1','attempt-1',{title:'قميص',description:'one'});assert.equal(a.status,201);
    const retry=await post('s1','attempt-1',{title:'قميص',description:'one'});assert.equal(retry.status,200);assert.equal(retry.body.product.id,a.body.product.id);
    assert.equal((await post('s1','attempt-1',{title:'other',description:'one'})).status,409);
    assert.equal((await post('s2','attempt-1',{title:'قميص',description:'one'})).status,409);
    assert.equal((await post('s1','attempt-1',{title:'قميص',description:'one'},'u2')).status,409);
    assert.equal((await post('s1','new',{title:'stolen'},'u3')).status,404);
    const independent=await post('s3','attempt-1',{title:'isolated'},'u3');assert.equal(independent.status,201);
    sql.prepare("INSERT INTO native_store_idempotency(tenant_id,key,operation,response_json,created_at) VALUES('t1','legacy','product.create','{}','2026')").run();
    assert.deepEqual(await post('s1','legacy',{title:'old'}),{status:409,body:{error:'IDEMPOTENCY_LEGACY_KEY'}});
    const results=await Promise.all(Array.from({length:5},()=>post('s1','concurrent',{title:'concurrent'})));
    assert.deepEqual(results.map(x=>x.status).sort(),[200,200,200,200,201]);
    assert.equal(new Set(results.map(x=>x.body.product.id)).size,1);
    assert.equal(sql.prepare("SELECT count(*) n FROM native_store_products WHERE tenant_id='t1'").get().n,2);
    assert.equal(sql.prepare("SELECT count(*) n FROM native_store_audit_events WHERE tenant_id='t1'").get().n,2);
  } finally {sql.close();await rm(dir,{recursive:true,force:true});}
});
