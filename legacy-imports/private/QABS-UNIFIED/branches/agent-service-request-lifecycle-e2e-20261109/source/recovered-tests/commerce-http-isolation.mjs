import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve, join } from 'node:path';
const root = process.env.QABS_ARCHIVE_ROOT;
if (!root) throw new Error('Set QABS_ARCHIVE_ROOT to the isolated restored archive root');
globalThis.fetch = async () => { throw new Error('Outbound network forbidden in this test'); };
const { default: worker } = await import(pathToFileURL(join(resolve(root), 'commerce/worker.mjs')).href);
import { webcrypto, pbkdf2Sync } from 'node:crypto';
globalThis.crypto ??= webcrypto;
const db = new DatabaseSync(':memory:');
db.exec(readFileSync(join(resolve(root), 'commerce/schema.snapshot.sql'),'utf8'));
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
 const res=await worker.fetch(req,env,{});let data=null;try{data=await res.json()}catch{}return {status:res.status,data,headers:res.headers};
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
await test('Tenant A cannot modify Tenant B store by ID',async()=> (await call('/api/stores/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',{method:'PUT',token:tokenA,origin:env.APP_ORIGIN,csrf:csrfA,body:{template:'classic',color:'#ffffff'}})).status===404);
await test('Tenant A cannot delete Tenant B product',async()=>{const r=await call('/api/stores/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/products/22222222-2222-4222-8222-222222222222',{method:'DELETE',token:tokenA,origin:env.APP_ORIGIN,csrf:csrfA});return r.status===404 && db.prepare('SELECT COUNT(*) AS n FROM qs_products WHERE id=?').get('22222222-2222-4222-8222-222222222222').n===1});
await test('Ordinary merchant cannot list admin stores',async()=> (await call('/api/admin/stores',{token:tokenA})).status===403);
await test('Ordinary merchant cannot list admin categories',async()=> (await call('/api/admin/categories',{token:tokenA})).status===403);
await test('Ordinary merchant cannot suspend another store',async()=>{const r=await call('/api/admin/suspend',{method:'POST',token:tokenA,origin:env.APP_ORIGIN,csrf:csrfA,body:{store_id:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'}});return r.status===403 && db.prepare('SELECT status FROM qs_stores WHERE id=?').get('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb').status!=='suspended'});
await test('Spoofed owner_id cannot assign a store to another user',async()=>{const r=await call('/api/stores',{method:'POST',token:tokenA,origin:env.APP_ORIGIN,csrf:csrfA,body:{name:'Spoof owner test',slug:'spoof-owner-test',plan_id:'basic',template:'classic',owner_id:'user-b'}});if(r.status===201)return db.prepare('SELECT owner_id FROM qs_stores WHERE id=?').get(r.data.id).owner_id==='user-a';return r.status>=400 && r.status<500});
// Additional synthetic order and service-request ownership checks.
const draftB='33333333-3333-4333-8333-333333333333', serviceB='44444444-4444-4444-8444-444444444444';
seed("INSERT INTO qs_buyer_order_drafts(id,buyer_id,store_id,attempt_id,request_hash,quote_fingerprint,snapshot_json,subtotal_cents,currency,state,created_at,expires_at) VALUES(?,?,?,?,?,?,?,?,?,'draft',?,?)",draftB,'user-b','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','attempt-b','a'.repeat(64),'b'.repeat(64),JSON.stringify({lines:[],store_name:'Tenant B'}),500,'USD',stamp,now+3600);
seed("INSERT INTO qs_service_requests(id,owner_id,portal_slug,selection_json,attempt_id,created_at,updated_at) VALUES(?,?,?,?,?,?,?)",serviceB,'user-b','stores','{}','attempt-service-b',stamp,stamp);
await test('Owner B can read B order draft',async()=> (await call(`/api/buyer/order-drafts/${draftB}`,{token:tokenB})).status===200);
await test('Tenant A cannot read B order draft',async()=> (await call(`/api/buyer/order-drafts/${draftB}`,{token:tokenA})).status===404);
await test('Tenant A cannot cancel B order draft',async()=>{const r=await call(`/api/buyer/order-drafts/${draftB}/cancel`,{method:'POST',token:tokenA,origin:env.APP_ORIGIN,csrf:csrfA,body:{}});return r.status===404&&db.prepare('SELECT state FROM qs_buyer_order_drafts WHERE id=?').get(draftB).state==='draft'});
await test('Tenant A cannot access B merchant orders',async()=> (await call('/api/stores/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/order-drafts',{token:tokenA})).status===404);
await test('Owner B can read B service brief',async()=> (await call(`/api/service-requests/${serviceB}/store-brief`,{token:tokenB})).status===200);
await test('Tenant A cannot read B service brief',async()=> (await call(`/api/service-requests/${serviceB}/store-brief`,{token:tokenA})).status===404);
await test('Ordinary merchant cannot access admin service requests',async()=> (await call('/api/admin/service-requests',{token:tokenA})).status===403);
// Synthetic magic-link consumption: no email provider and no live network.
const magicToken='c'.repeat(64), expiredToken='d'.repeat(64);
seed('INSERT INTO qs_magic_tokens(hash,email,expires_at) VALUES(?,?,?),(?,?,?)',await hash(magicToken),'new-user@example.test',now+600,await hash(expiredToken),'expired@example.test',now-1);
let newSession=null;
await test('Magic link requires correct Origin',async()=> (await call('/api/auth/consume',{method:'POST',origin:'https://attacker.example',body:{token:magicToken}})).status===403);
await test('Expired magic link is rejected',async()=> (await call('/api/auth/consume',{method:'POST',origin:env.APP_ORIGIN,body:{token:expiredToken}})).status===401);
await test('Valid magic link creates new user and a secure session',async()=>{const r=await call('/api/auth/consume',{method:'POST',origin:env.APP_ORIGIN,body:{token:magicToken}}), cookie=r.headers.get('set-cookie')||'',match=cookie.match(/qs_session=([a-f0-9]{64})/);if(!(r.status===200&&match&&cookie.includes('Secure')&&cookie.includes('HttpOnly')&&cookie.includes('SameSite=Strict')))return false;newSession=match[1];return !!db.prepare('SELECT id FROM qs_users WHERE email=?').get('new-user@example.test')&&(await call('/api/stores',{token:newSession})).status===200});
await test('Magic link cannot be consumed twice',async()=> (await call('/api/auth/consume',{method:'POST',origin:env.APP_ORIGIN,body:{token:magicToken}})).status===401);
await test('Email delivery fails closed when provider is unconfigured',async()=> (await call('/api/auth/request',{method:'POST',origin:env.APP_ORIGIN,body:{email:'new-user@example.test',intent:'signup'}})).status===503);
// Synthetic service-request lifecycle: no payment or fulfillment.
let serviceCreated=null,selection=null,attempt='55555555-5555-4555-8555-555555555555';
await test('Formation service exposes selectable fields',async()=>{const r=await call('/api/service-portals/formation',{token:tokenA});if(r.status!==200||!Array.isArray(r.data.fields)||!r.data.fields.every(f=>f.options?.length))return false;selection=Object.fromEntries(r.data.fields.map(f=>[f.key,f.options[0]]));return true});
await test('Formation request creates an unpaid draft for its owner',async()=>{const r=await call('/api/service-portals/formation/drafts',{method:'POST',token:tokenA,origin:env.APP_ORIGIN,csrf:csrfA,body:{selection,attemptId:attempt}});if(r.status!==201||r.data.status!=='draft'||r.data.paymentConfirmed!==false)return false;serviceCreated=r.data.id;const row=db.prepare('SELECT owner_id,status,payment_status FROM qs_service_requests WHERE id=?').get(serviceCreated);return row.owner_id==='user-a'&&row.status==='draft'&&row.payment_status==='unpaid'});
await test('Replayed formation request does not duplicate draft',async()=>{const r=await call('/api/service-portals/formation/drafts',{method:'POST',token:tokenA,origin:env.APP_ORIGIN,csrf:csrfA,body:{selection,attemptId:attempt}});return r.status===200&&r.data.id===serviceCreated&&r.data.duplicate===true&&db.prepare('SELECT COUNT(*) AS n FROM qs_service_requests WHERE owner_id=? AND attempt_id=?').get('user-a',attempt).n===1});
await test('Other tenant cannot read created service request',async()=> (await call(`/api/service-requests/${serviceCreated}`,{token:tokenB})).status===404);
await test('Other tenant cannot request review of created service request',async()=> (await call(`/api/service-requests/${serviceCreated}/review`,{method:'POST',token:tokenB,origin:env.APP_ORIGIN,csrf:csrfB,body:{confirm:true}})).status===404);
await test('Owner review requires confirmation',async()=> (await call(`/api/service-requests/${serviceCreated}/review`,{method:'POST',token:tokenA,origin:env.APP_ORIGIN,csrf:csrfA,body:{confirm:false}})).status===400);
await test('Owner can submit draft for review without initiating payment or execution',async()=>{const r=await call(`/api/service-requests/${serviceCreated}/review`,{method:'POST',token:tokenA,origin:env.APP_ORIGIN,csrf:csrfA,body:{confirm:true}});const row=db.prepare('SELECT status,payment_status FROM qs_service_requests WHERE id=?').get(serviceCreated);return r.status===200&&r.data.status==='under_review'&&r.data.paymentConfirmed===false&&r.data.executionStarted===false&&row.status==='under_review'&&row.payment_status==='unpaid'});
await test('Review cannot be submitted twice',async()=> (await call(`/api/service-requests/${serviceCreated}/review`,{method:'POST',token:tokenA,origin:env.APP_ORIGIN,csrf:csrfA,body:{confirm:true}})).status===409);
// Stubbed email delivery: the stub never sends a message or reaches a provider.
let deliveredLinkToken=null;
await test('Signup email request creates a link using a stubbed provider',async()=>{const blocked=globalThis.fetch;env.RESEND_API_KEY='synthetic-test-key';globalThis.fetch=async(url,options)=>{if(url!=='https://api.resend.com/emails')throw new Error('unexpected outbound destination');const mail=JSON.parse(options.body);if(mail.to?.[0]!=='stub-user@example.test')throw new Error('unexpected recipient');deliveredLinkToken=mail.text.match(/#token=([a-f0-9]{64})/)?.[1];return new Response('{}',{status:200})};try{const r=await call('/api/auth/request',{method:'POST',origin:env.APP_ORIGIN,body:{email:'stub-user@example.test',intent:'signup'}});return r.status===200&&!!deliveredLinkToken}finally{globalThis.fetch=blocked;delete env.RESEND_API_KEY}});
await test('Stubbed email link creates a user session',async()=>{const r=await call('/api/auth/consume',{method:'POST',origin:env.APP_ORIGIN,body:{token:deliveredLinkToken}});return r.status===200&&!!db.prepare('SELECT id FROM qs_users WHERE email=?').get('stub-user@example.test')});
await test('Authenticated session can log out and is then rejected',async()=>{const csrf=db.prepare('SELECT csrf FROM qs_sessions WHERE hash=?').get(await hash(newSession)).csrf;const logout=await call('/api/auth/logout',{method:'POST',token:newSession,origin:env.APP_ORIGIN,csrf});return logout.status===200&&(logout.headers.get('set-cookie')||'').includes('Max-Age=0')&&(await call('/api/stores',{token:newSession})).status===401});
const password='synthetic-password-01',salt='ab'.repeat(16), iterations=100000, newUser=db.prepare('SELECT id FROM qs_users WHERE email=?').get('new-user@example.test').id;
seed('INSERT INTO qs_password_credentials(user_id,salt,hash,iterations,updated_at) VALUES(?,?,?,?,?)',newUser,salt,pbkdf2Sync(password,Buffer.from(salt,'hex'),iterations,32,'sha256').toString('hex'),iterations,stamp);
await test('Wrong synthetic password is rejected',async()=> (await call('/api/auth/password-login',{method:'POST',origin:env.APP_ORIGIN,body:{email:'new-user@example.test',password:'wrong-password'}})).status===401);
await test('Valid synthetic password creates a secure session',async()=>{const r=await call('/api/auth/password-login',{method:'POST',origin:env.APP_ORIGIN,body:{email:'new-user@example.test',password}}),cookie=r.headers.get('set-cookie')||'',match=cookie.match(/qs_session=([a-f0-9]{64})/);return r.status===200&&!!match&&cookie.includes('HttpOnly')&&cookie.includes('Secure')&&(await call('/api/stores',{token:match[1]})).status===200});
await test('Password login rejects incorrect Origin',async()=> (await call('/api/auth/password-login',{method:'POST',origin:'https://attacker.example',body:{email:'new-user@example.test',password}})).status===403);
// Synthetic administrator checks: local fixture only, no real admin account.
const adminToken='e'.repeat(64),adminCsrf='csrf-admin';
seed('INSERT INTO qs_users(id,email,created_at) VALUES(?,?,?)','synthetic-admin','admin@example.test',stamp);
seed('INSERT INTO qs_sessions(hash,user_id,csrf,expires_at) VALUES(?,?,?,?)',await hash(adminToken),'synthetic-admin',adminCsrf,now+3600);
seed("INSERT INTO qs_session_security(hash,auth_method,email_verified_at) VALUES(?, 'magic_link', ?)",await hash(adminToken),now);
await test('Synthetic admin sees the submitted formation request and its selections',async()=>{const r=await call('/api/admin/service-requests',{token:adminToken});const item=r.data?.requests?.find(x=>x.id===serviceCreated);return r.status===200&&item?.status==='under_review'&&JSON.stringify(item.selection)===JSON.stringify(selection)&&r.data.executionEnabled===false});
await test('Ordinary merchant cannot view the admin review list',async()=> (await call('/api/admin/service-requests',{token:tokenA})).status===403);
console.log(JSON.stringify({passed:tests.filter(t=>t.ok).length,total:tests.length,tests},null,2));
if(tests.some(t=>!t.ok))process.exitCode=1;
