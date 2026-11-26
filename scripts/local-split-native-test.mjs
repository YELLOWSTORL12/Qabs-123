// Direct module test using isolated Miniflare D1 databases; not the complete app.
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {AUTH_SCHEMA,sha256} from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/auth.mjs';
import {ensureSchema} from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/platform.mjs';
import {ensureStandaloneStoreSchema} from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/store-schema.mjs';
import {commerceRoute} from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/commerce.mjs';
import {nativeStoreCommerceRoute} from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/native-store-commerce.mjs';
const require=createRequire(resolve(process.env.QABS_LOCAL_TEST_PACKAGE_ROOT||process.cwd(),'package.json'));const {Miniflare}=require('miniflare');
const mf=new Miniflare({modules:true,script:'export default {fetch(){return new Response("local")}}',compatibilityDate:'2026-08-06',d1Databases:{AUTH:'synthetic-auth-services',STORES:'synthetic-stores'}});
try {
 const auth=await mf.getD1Database('AUTH'),stores=await mf.getD1Database('STORES');
 const statements=s=>s.split(';').map(x=>x.trim()).filter(Boolean);
 await auth.batch(statements(AUTH_SCHEMA).map(s=>auth.prepare(s)));await ensureSchema(auth);await ensureStandaloneStoreSchema(stores);
 const created='2026-01-01T00:00:00Z';
 for(const id of ['a','b']) {
  await auth.prepare('INSERT INTO staging_users(id,email,password_hash,role,created_at) VALUES (?1,?2,?3,?4,?5)').bind(id,id+'@example.invalid','unused','customer',created).run();
  await auth.prepare('INSERT INTO staging_sessions(token_hash,user_id,expires_at,created_at) VALUES (?1,?2,?3,?4)').bind(await sha256('session-'+id),id,Math.floor(Date.now()/1000)+3600,created).run();
 }
 await auth.prepare("INSERT INTO staging_tenants(id,name,created_at) VALUES ('t','Synthetic',?1)").bind(created).run();
 for(const id of ['a','b']) await auth.prepare("INSERT INTO staging_tenant_members(tenant_id,user_id,role,created_at) VALUES ('t',?1,?2,?3)").bind(id,id==='a'?'owner':'customer',created).run();
 await stores.prepare("INSERT INTO staging_stores(id,tenant_id,name,slug,status,created_at) VALUES ('s','t','Synthetic Store','synthetic-store','draft',?1)").bind(created).run();
 await stores.prepare("INSERT INTO staging_store_access(store_id,tenant_id,user_id,role,created_at) VALUES ('s','t','a','owner',?1)").bind(created).run();
 const env={AUTH_DB:auth,SERVICES_DB:auth,STORES_DB:stores};
 const partialUrl=new URL('https://local.example.invalid/api/native-commerce/stores/s/products');const partial=await nativeStoreCommerceRoute(new Request(partialUrl),{AUTH_DB:auth,DB:auth},partialUrl);assert.equal(partial.status,503);
 const call=async(id,method='GET')=>{const url=new URL('https://local.example.invalid/api/native-commerce/stores/s/products');const req=new Request(url,{method,headers:{cookie:'qabs_staging_session=session-'+id,origin:url.origin,'content-type':'application/json','idempotency-key':'synthetic-key'},...(method==='POST'?{body:JSON.stringify({title:'Synthetic product'})}:{})});const r=await nativeStoreCommerceRoute(req,env,url);return {status:r.status,body:await r.json()};};
 assert.equal((await call('a','POST')).status,201);assert.equal((await call('a')).body.products.length,1);assert.equal((await call('b')).status,404);
 await auth.prepare("INSERT INTO staging_user_role_grants(grant_id,user_id,role,granted_at,reason) VALUES ('b-grant','b','store_staff',?1,'synthetic')").bind(created).run();
 await stores.prepare("INSERT INTO staging_store_access(store_id,tenant_id,user_id,role,created_at) VALUES ('s','t','b','staff',?1)").bind(created).run();assert.equal((await call('b')).status,200);
 await auth.prepare("UPDATE staging_user_role_grants SET revoked_at=?1 WHERE grant_id='b-grant'").bind(created).run();assert.equal((await call('b')).status,404);
 // Exercise the platform store APIs directly against separated local bindings.
 await auth.prepare("UPDATE staging_user_role_grants SET revoked_at=NULL WHERE grant_id='b-grant'").run();
 const platform=async(id,path,method='GET',body)=>{const url=new URL('https://local.example.invalid/api/platform'+path);const r=await commerceRoute(new Request(url,{method,headers:{cookie:'qabs_staging_session=session-'+id,origin:url.origin,'content-type':'application/json'},...(body?{body:JSON.stringify(body)}:{})}),env,url);return {status:r.status,body:await r.json()};};
 const partialPlatform=await commerceRoute(new Request('https://local.example.invalid/api/platform/stores'),{AUTH_DB:auth,DB:auth},new URL('https://local.example.invalid/api/platform/stores'));assert.equal(partialPlatform.status,503);
 const createdStore=await platform('a','/stores','POST',{name:'Split test',slug:'split-test'});assert.equal(createdStore.status,201);const sid=createdStore.body.store.id;
 assert.ok((await platform('a','/stores')).body.stores.some(x=>x.id===sid));assert.ok(!(await platform('b','/stores')).body.stores.some(x=>x.id===sid));assert.equal((await platform('b','/stores/'+sid)).status,404);
 assert.equal((await platform('a','/stores/'+sid+'/config','PATCH',{description:'synthetic'})).status,200);assert.equal((await platform('b','/stores/'+sid+'/config')).status,404);
 assert.equal((await platform('a','/stores/'+sid+'/orders','POST',{total_cents:100,currency:'USD'})).status,201);assert.equal((await platform('b','/stores/'+sid+'/orders')).status,404);
 assert.equal((await platform('a','/stores/'+sid+'/staff/b','POST',{reason:'synthetic'})).status,201);assert.equal((await platform('b','/stores/'+sid)).status,200);await auth.prepare("UPDATE staging_user_role_grants SET revoked_at=?1 WHERE grant_id='b-grant'").bind(created).run();assert.equal((await platform('b','/stores/'+sid)).status,404);assert.ok(!(await platform('b','/stores')).body.stores.some(x=>x.id===sid));await auth.prepare("UPDATE staging_user_role_grants SET revoked_at=NULL WHERE grant_id='b-grant'").run();assert.equal((await platform('a','/stores/'+sid+'/staff/b','DELETE',{reason:'synthetic'})).status,200);assert.equal((await platform('b','/stores/'+sid)).status,404);
 await auth.prepare("INSERT INTO staging_user_role_grants(grant_id,user_id,role,granted_at,reason) VALUES ('a-admin','a','admin',?1,'synthetic')").bind(created).run();assert.equal((await platform('b','/admin/stores')).status,403);assert.equal((await platform('a','/admin/stores')).status,200);assert.equal((await platform('a','/admin/stores/'+sid+'/status','POST',{status:'in_review'})).status,200);
 console.log('Split platform store APIs: create/list/config/order/staff/review local checks passed.');
 const identityTables=await stores.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('staging_users','staging_sessions','staging_tenants','staging_user_role_grants')").all();assert.equal(identityTables.results.length,0);
 const storeTables=await auth.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('staging_stores','native_store_products')").all();assert.equal(storeTables.results.length,0);
 console.log('Split native route local D1: owner product create/read, same-tenant denial, explicit staff and role revocation passed; no identity tables in store D1.');
}finally{await mf.dispose()}
