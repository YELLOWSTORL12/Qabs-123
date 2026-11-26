import test from 'node:test';
import assert from 'node:assert/strict';
import initSqlJs from 'sql.js';
import {createRequire} from 'node:module';
import {ensureStandaloneStoreSchema,standaloneVisibleStore} from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/store-schema.mjs';
const require=createRequire(import.meta.url);
const SQL=await initSqlJs({locateFile:f=>require.resolve('sql.js/dist/'+f)});
function d1(db) {return {prepare(sql){const wrap=(params=[])=>({bind:(...args)=>wrap(args),run:async()=>{db.run(sql,params)},first:async()=>{const stmt=db.prepare(sql);try{stmt.bind(params);return stmt.step()?stmt.getAsObject():null}finally{stmt.free()}}});return wrap()}}}
test('standalone store schema enforces local foreign keys without identity replicas',async()=>{
 const db=new SQL.Database();db.run('PRAGMA foreign_keys=ON');const store=d1(db);await ensureStandaloneStoreSchema(store);
 const names=db.exec("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")[0].values.flat();assert.ok(names.includes('staging_stores'));assert.ok(names.includes('native_store_products'));assert.ok(!names.includes('staging_users'));assert.ok(!names.includes('staging_tenants'));assert.ok(!names.includes('staging_user_role_grants'));
 for(const name of names){const refs=db.exec(`PRAGMA foreign_key_list("${name}")`);if(refs.length)for(const row of refs[0].values)assert.ok(names.includes(row[2]),`${name} references external table ${row[2]}`);}
 db.run("INSERT INTO staging_stores(id,tenant_id,name,slug,status,created_at) VALUES('s','t','A','a','draft','now')");
 db.run("INSERT INTO staging_store_access(store_id,tenant_id,user_id,role,created_at) VALUES('s','t','owner','owner','now'),('s','t','staff','staff','now')");
 assert.equal((await standaloneVisibleStore(store,'t','s',{id:'owner',roles:['customer']})).id,'s');
 assert.equal((await standaloneVisibleStore(store,'t','s',{id:'staff',roles:['store_staff']})).id,'s');
 assert.equal(await standaloneVisibleStore(store,'t','s',{id:'staff',roles:['customer']}),null);
 assert.equal(await standaloneVisibleStore(store,'t','s',{id:'other',roles:['store_staff']}),null);
 assert.equal(await standaloneVisibleStore(store,'other','s',{id:'owner',roles:['customer']}),null);
 assert.throws(()=>db.run("INSERT INTO staging_store_access(store_id,tenant_id,user_id,role,created_at) VALUES('missing','t','u','owner','now')"),/FOREIGN KEY constraint failed/);
 db.close();
});
