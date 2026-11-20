import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import worker from '../commerce/worker.mjs';
import { webcrypto } from 'node:crypto';
globalThis.crypto ??= webcrypto;
const db = new DatabaseSync(':memory:');
db.exec(readFileSync(new URL('../commerce/schema.snapshot.sql', import.meta.url),'utf8'));
class Stmt {
  constructor(sql){this.sql=sql;this.args=[]}
  bind(...args){this.args=args;return this}
  first(){const r=db.prepare(this.sql).get(...this.args);return r?Object.fromEntries(Object.entries(r)):null}
  all(){return {results:db.prepare(this.sql).all(...this.args).map(r=>Object.fromEntries(Object.entries(r)))}}
  run(){const r=db.prepare(this.sql).run(...this.args);return {success:true,meta:{changes:Number(r.changes),last_row_id:Number(r.lastInsertRowid)}}}
}
const D1={prepare(sql){return new Stmt(sql)},batch(stmts){return Promise.resolve(stmts.map(s=>s.run()))}};
const now=Math.floor(Date.now()/1000),stamp=new Date().toISOString();
const seed=(sql,...args)=>db.prepare(sql).run(...args);
seed("INSERT INTO qs_users(id,email,created_at) VALUES('user-a','a@example.test',?),( 'user-b','b@example.test',?)",stamp,stamp);
seed("INSERT INTO qs_plans(id,title,product_limit,price_cents,cycle,status) VALUES('basic','Basic',25,1000,'month','approved')");
seed("INSERT INTO qs_stores(id,owner_id,slug,name,plan_id,created_at,updated_at) VALUES('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','user-a','tenant-a','Tenant A','basic',?,?),( 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','user-b','tenant-b','Tenant B','basic',?,?)",stamp,stamp,stamp,stamp);
seed("INSERT INTO qs_products(id,store_id,title,price_cents,stock,status,created_at,updated_at) VALUES('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','A product',100,3,'draft',?,?),( '22222222-2222-4222-8222-222222222222','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','B product',200,4,'draft',?,?)",stamp,stamp,stamp,stamp);
const tokenA='a'.repeat(64), tokenB='b'.repeat(64), csrfA='csrf-a', csrfB='csrf-b';
const hash=async t=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t)))).map(x=>x.toString(16).padStart(2,'0')).join('');
seed('INSERT INTO qs_sessions(hash,user_id,csrf,expires_at) VALUES(?,?,?,?),(?,?,?,?)',await hash(tokenA),'user-a',csrfA,now+3600,await hash(tokenB),'user-b',csrfB,now+3600);
seed("INSERT INTO qs_session_security(hash,auth_method,email_verified_at) VALUES(?, 'magic_link', ?),(?, 'magic_link', ?)",await hash(tokenA),now,await hash(tokenB),now);
const env={DB:D1,APP_ORIGIN:'https://preview.example.test',ADMIN_EMAIL:'admin@example.test'};
async function call(path,{method='GET',token,origin,csrf,body}={}){
 const headers=new Headers();if(token)headers.set('Cookie',`qs_session=${token}`);if(origin)headers.set('Origin',origin);if(csrf)headers.set('X-CSRF-Token',csrf);if(body!==undefined)headers.set('Content-Type','application/json');
 const req=new Request(env.APP_ORIGIN+path,{method,headers,...(body!==undefined?{body:JSON.stringify(body)}:{})});
 const res=await worker.fetch(req,env,{});let data=null;try{data=await res.json()}catch{}return {status:res.status,data};
}
const tests=[];
const test=async(name,fn)=>{try{const result=await fn();if(!result)throw Error('assertion failed');tests.push({name,ok:true})}catch(e){tests.push({name,ok:false,error:String(e.message||e)})}};
await test('Unauthenticated API request is rejected (401)',async()=> (await call('/api/stores')).status===401);
await test('Invalid session token is rejected (401)',async()=> (await call('/api/stores',{token:'f'.repeat(64)})).status===401);
await test('Tenant A receives only its own store',async()=>{const r=await call('/api/stores',{token:tokenA});return r.status===200&&r.data.stores.length===1&&r.data.stores[0].id==='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'});
await test('Tenant B receives only its own store',async()=>{const r=await call('/api/stores',{token:tokenB});return r.status===200&&r.data.stores.length===1&&r.data.stores[0].id==='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'});
await test('Tenant A product endpoint returns only A products',async()=>{const r=await call('/api/stores/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/products',{token:tokenA});return r.status===200&&r.data.products.length===1&&r.data.products[0].title==='A product'});
await test('Tenant A cannot open Tenant B store product endpoint (404)',async()=> (await call('/api/stores/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/products',{token:tokenA})).status===404);
await test('Tenant A cannot update Tenant B product through Tenant A store (404)',async()=> (await call('/api/stores/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/products/22222222-2222-4222-8222-222222222222',{method:'PUT',token:tokenA,origin:env.APP_ORIGIN,csrf:csrfA,body:{title:'Hijack',description:'',price_cents:1,stock:1,status:'draft'}})).status===404);
await test('POST without Origin is rejected (403)',async()=> (await call('/api/stores',{method:'POST',token:tokenA,csrf:csrfA,body:{}})).status===403);
await test('POST with wrong Origin is rejected (403)',async()=> (await call('/api/stores',{method:'POST',token:tokenA,origin:'https://attacker.example',csrf:csrfA,body:{}})).status===403);
await test('POST with missing CSRF is rejected (403)',async()=> (await call('/api/stores',{method:'POST',token:tokenA,origin:env.APP_ORIGIN,body:{}})).status===403);
await test('POST with wrong CSRF is rejected (403)',async()=> (await call('/api/stores',{method:'POST',token:tokenA,origin:env.APP_ORIGIN,csrf:'wrong',body:{}})).status===403);
await test('POST with valid Origin/CSRF can create only a draft for own tenant',async()=>{const r=await call('/api/stores',{method:'POST',token:tokenA,origin:env.APP_ORIGIN,csrf:csrfA,body:{name:'A draft store',slug:'a-new-store',plan_id:'basic',template:'classic'}});if(r.status!==201||r.data.status!=='draft')return false;const owner=db.prepare("SELECT owner_id,status FROM qs_stores WHERE id=?").get(r.data.id);return owner.owner_id==='user-a'&&owner.status==='draft'});
await test('Tenant B cannot see Tenant A newly created store',async()=>{const r=await call('/api/stores',{token:tokenB});return r.status===200&&r.data.stores.length===1&&r.data.stores[0].id==='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'});
console.log(JSON.stringify({passed:tests.filter(t=>t.ok).length,total:tests.length,tests},null,2));
if(tests.some(t=>!t.ok))process.exitCode=1;
