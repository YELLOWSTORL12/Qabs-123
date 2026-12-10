import test from 'node:test';import assert from 'node:assert/strict';import {DatabaseSync} from 'node:sqlite';import {pbkdf2Sync,createHash} from 'node:crypto';import {Script} from 'node:vm';import worker from '../infrastructure/cloudflare/workers/qabs-digital-portal-staging/worker.mjs';
const origin='https://portal.qabs1.store',pass='Local-test-password-2026!',salt='a1'.repeat(16);
function setup(){const raw=new DatabaseSync(':memory:');raw.exec(`CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT UNIQUE,password_hash TEXT,salt TEXT,iterations INTEGER,role TEXT,email_verified INTEGER,created_at TEXT);CREATE TABLE sessions(hash TEXT PRIMARY KEY,user_id TEXT,csrf TEXT,expires_at INTEGER);CREATE TABLE account_mfa(user_id TEXT,enabled INTEGER,version INTEGER);CREATE TABLE rate_limits(key TEXT PRIMARY KEY,window INTEGER,count INTEGER);CREATE TABLE email_login_challenges(id TEXT PRIMARY KEY,email TEXT,proof_hash TEXT,browser_hash TEXT,created_at INTEGER,expires_at INTEGER,attempts INTEGER,status TEXT);`);const hash=pbkdf2Sync(pass,Buffer.from(salt,'hex'),100000,32,'sha256').toString('hex');for(const [id,email,v] of [['verified','verified@example.invalid',1],['unverified','unverified@example.invalid',0]])raw.prepare('INSERT INTO users VALUES(?,?,?,?,?,?,?,?)').run(id,email,hash,salt,100000,'client',v,new Date().toISOString());let DB={prepare(sql){let stmt=raw.prepare(sql),args=[];return {bind(...a){args=a;return this},async first(){return stmt.get(...args)||null},async all(){return {results:stmt.all(...args)}},async run(){let out=stmt.run(...args);return {meta:{changes:Number(out.changes)}}}}}};return {raw,env:{APP_BASEPATH:'/studio',APP_ORIGIN:origin,CONSOLE_ENABLED:'true',REGISTRATION_ENABLED:'false',DB}}}
function req(path,method='GET',body,headers={}){return new Request(origin+path,{method,headers:{...(method!=='GET'?{Origin:origin,'Content-Type':'application/json'}:{}),...headers},...(body?{body:JSON.stringify(body)}:{})})}
async function login(env,email='verified@example.invalid'){let r=await worker.fetch(req('/workspace/api/auth/login','POST',{email,password:pass}),env);return {r,cookie:r.headers.get('set-cookie')?.split(';')[0]}}
test('corrected historical UI and disabled registration',async()=>{const{env}=setup();let r=await worker.fetch(req('/workspace/login'),env);assert.equal(r.status,200);r=await worker.fetch(req('/workspace/app.js'),env);assert.match(r.headers.get('content-type'),/javascript/);assert.doesNotThrow(()=>new Script(''));const js=await r.text();new Script(js);r=await worker.fetch(req('/workspace/api/config'),env);assert.equal((await r.json()).registration,false);r=await worker.fetch(req('/workspace/api/auth/register','POST',{email:'new@example.invalid',password:pass}),env);assert.equal(r.status,403);assert.equal((await r.json()).error,'registration_disabled')});
test('synthetic verified user login, session, CSRF and logout',async()=>{const{env}=setup(),{r,cookie}=await login(env);assert.equal(r.status,200);assert.match(r.headers.get('set-cookie'),/Secure; HttpOnly; SameSite=Strict/);let me=await worker.fetch(req('/workspace/api/me','GET',null,{Cookie:cookie}),env);assert.equal(me.status,200);let u=await me.json();assert.equal(u.id,'verified');let rejected=await worker.fetch(req('/workspace/api/auth/logout','POST',{}, {Cookie:cookie}),env);assert.equal(rejected.status,403);let logout=await worker.fetch(req('/workspace/api/auth/logout','POST',{}, {Cookie:cookie,'X-CSRF-Token':u.csrf}),env);assert.equal(logout.status,200);me=await worker.fetch(req('/workspace/api/me','GET',null,{Cookie:cookie}),env);assert.equal(me.status,401)});

test('synthetic login and logout pass through both repository gateways',async()=>{
  // This stub leaves HTML untouched; this test exercises routing, not HTMLRewriter.
  globalThis.HTMLRewriter=class {on(){return this}transform(r){return r}};
  const {default:portal}=await import('../infrastructure/cloudflare/workers/qabs-123-preview-c31cc600/worker.js');
  const {workspaceGateway}=await import('../infrastructure/cloudflare/workers/qabs-stores/workspace-gateway.mjs');
  const {env}=setup(); const studio={fetch:r=>worker.fetch(r,env)};
  const stores={fetch:async r=>{const out=await workspaceGateway(r,{STUDIO:studio});if(!out)throw Error('unhandled mock route '+new URL(r.url).pathname);return out}};
  const e={STORES:stores,API:{fetch:()=>Response.json({error:'not_tested'},{status:501})}};
  let page=await portal.fetch(req('/login?portal=workspace'),e);assert.equal(page.status,200);assert.match(page.headers.get('content-type'),/html/);
  let script=await portal.fetch(req('/workspace/app.js'),e);assert.equal(script.status,200);let body=await script.text();new Script(body);assert.match(body,/studio-priority-v2/);assert.match(body,/qabs-identity-ready/);
  let r=await portal.fetch(req('/workspace/api/auth/login','POST',{email:'verified@example.invalid',password:pass}),e);assert.equal(r.status,200);let cookie=r.headers.get('set-cookie').split(';')[0];
  r=await portal.fetch(req('/workspace/api/me','GET',null,{Cookie:cookie}),e);assert.equal(r.status,200);let u=await r.json();assert.equal(u.id,'verified');
  r=await portal.fetch(req('/workspace/api/auth/logout','POST',{}, {Cookie:cookie,'X-CSRF-Token':u.csrf}),e);assert.equal(r.status,200);
  r=await portal.fetch(req('/workspace/api/me','GET',null,{Cookie:cookie}),e);assert.equal(r.status,401);
});

test('unverified credentials and existing sessions cannot reach protected operations',async()=>{
  const {raw,env}=setup();let {r}=await login(env,'unverified@example.invalid');assert.equal(r.status,403);assert.equal((await r.json()).error,'email_verification_required');assert.equal(raw.prepare('SELECT count(*) n FROM sessions').get().n,0);
  r=await worker.fetch(req('/workspace/api/auth/login','POST',{email:'unverified@example.invalid',password:'Wrong-password-2026!'}),env);assert.equal(r.status,401);
  const token='a'.repeat(64),csrf='b'.repeat(64);raw.prepare('INSERT INTO sessions VALUES(?,?,?,?)').run(createHash('sha256').update(token).digest('hex'),'unverified',csrf,Math.floor(Date.now()/1000)+1000);const cookie='__Host-qdp_session='+token;
  r=await worker.fetch(req('/workspace/api/me','GET',null,{Cookie:cookie}),env);assert.equal(r.status,200);assert.equal((await r.json()).emailVerified,false);
  r=await worker.fetch(req('/workspace/api/requests','GET',null,{Cookie:cookie}),env);assert.equal(r.status,403);assert.equal((await r.json()).error,'email_verification_required');
  r=await worker.fetch(req('/workspace/api/store-drafts','POST',{}, {Cookie:cookie,'X-CSRF-Token':csrf}),env);assert.equal(r.status,403);assert.equal((await r.json()).error,'email_verification_required');
  r=await worker.fetch(req('/workspace/api/auth/logout','POST',{}, {Cookie:cookie,'X-CSRF-Token':csrf}),env);assert.equal(r.status,200);
});

test('synthetic email code verifies an existing account once and permits password login',async()=>{
  const {raw,env}=setup();Object.assign(env,{EMAIL_LOGIN_ENABLED:'true',RESEND_API_KEY:'synthetic-test-only',MAIL_FROM:'test@example.invalid'});let sent='';const oldFetch=globalThis.fetch;globalThis.fetch=async(url,options)=>{assert.equal(url,'https://api.resend.com/emails');sent=JSON.parse(options.body).text;return new Response('ok',{status:200})};
  try{let r=await worker.fetch(req('/workspace/api/auth/email/start','POST',{email:'unverified@example.invalid'}),env);assert.equal(r.status,200);let data=await r.json(),cookie=r.headers.get('set-cookie').split(';')[0];const code=sent.match(/Sign-in code: (\d{8})/)[1],wrong=code==='00000000'?'00000001':'00000000';
    r=await worker.fetch(req('/workspace/api/auth/email/verify','POST',{challenge_id:data.challenge_id,code:wrong},{Cookie:cookie}),env);assert.equal(r.status,401);assert.equal(raw.prepare('SELECT email_verified FROM users WHERE id=?').get('unverified').email_verified,0);
    r=await worker.fetch(req('/workspace/api/auth/email/verify','POST',{challenge_id:data.challenge_id,code},{Cookie:cookie}),env);assert.equal(r.status,200);assert.equal(raw.prepare('SELECT email_verified FROM users WHERE id=?').get('unverified').email_verified,1);
    r=await worker.fetch(req('/workspace/api/auth/email/verify','POST',{challenge_id:data.challenge_id,code},{Cookie:cookie}),env);assert.equal(r.status,401);
    ({r}=await login(env,'unverified@example.invalid'));assert.equal(r.status,200);
  }finally{globalThis.fetch=oldFetch}
});

test('expired synthetic email code cannot verify or create an account',async()=>{
  const {raw,env}=setup();Object.assign(env,{EMAIL_LOGIN_ENABLED:'true',RESEND_API_KEY:'synthetic-test-only',MAIL_FROM:'test@example.invalid'});let sent='';const oldFetch=globalThis.fetch;globalThis.fetch=async(url,options)=>{sent=JSON.parse(options.body).text;return new Response('ok',{status:200})};
  try{let r=await worker.fetch(req('/workspace/api/auth/email/start','POST',{email:'unverified@example.invalid'}),env);assert.equal(r.status,200);const data=await r.json(),cookie=r.headers.get('set-cookie').split(';')[0],code=sent.match(/Sign-in code: (\d{8})/)[1];raw.prepare('UPDATE email_login_challenges SET expires_at=0 WHERE id=?').run(data.challenge_id);r=await worker.fetch(req('/workspace/api/auth/email/verify','POST',{challenge_id:data.challenge_id,code},{Cookie:cookie}),env);assert.equal(r.status,401);assert.equal(raw.prepare('SELECT email_verified FROM users WHERE id=?').get('unverified').email_verified,0)}finally{globalThis.fetch=oldFetch}
});

test('email delivery failure does not verify account or leave a usable challenge',async()=>{
 const {raw,env}=setup();Object.assign(env,{EMAIL_LOGIN_ENABLED:'true',RESEND_API_KEY:'synthetic-test-only',MAIL_FROM:'test@example.invalid'});const old=globalThis.fetch;globalThis.fetch=async()=>new Response('unavailable',{status:503});try{const r=await worker.fetch(req('/workspace/api/auth/email/start','POST',{email:'unverified@example.invalid'}),env);assert.equal(r.status,503);assert.equal((await r.json()).error,'email_delivery_unavailable');assert.equal(raw.prepare('SELECT count(*) n FROM email_login_challenges').get().n,0);assert.equal(raw.prepare('SELECT email_verified FROM users WHERE id=?').get('unverified').email_verified,0)}finally{globalThis.fetch=old}
});
test('email code cannot create a new account with registration disabled',async()=>{
 const {raw,env}=setup();Object.assign(env,{EMAIL_LOGIN_ENABLED:'true',RESEND_API_KEY:'synthetic-test-only',MAIL_FROM:'test@example.invalid'});let sent='';const old=globalThis.fetch;globalThis.fetch=async(u,o)=>{sent=JSON.parse(o.body).text;return new Response('ok',{status:200})};try{let r=await worker.fetch(req('/workspace/api/auth/email/start','POST',{email:'new@example.invalid'}),env);assert.equal(r.status,200);const d=await r.json(),cookie=r.headers.get('set-cookie').split(';')[0],code=sent.match(/Sign-in code: (\d{8})/)[1];r=await worker.fetch(req('/workspace/api/auth/email/verify','POST',{challenge_id:d.challenge_id,code},{Cookie:cookie}),env);assert.equal(r.status,401);assert.equal(raw.prepare('SELECT count(*) n FROM users').get().n,2)}finally{globalThis.fetch=old}
});


test('deployed stores gateway prefixed Studio paths resolve without redirects',async()=>{
 const {env}=setup();let r=await worker.fetch(req('/studio/workspace/login'),env);assert.equal(r.status,200);assert.match(r.headers.get('content-type'),/html/);
 r=await worker.fetch(req('/studio/workspace/app.js'),env);assert.equal(r.status,200);assert.match(r.headers.get('content-type'),/javascript/);new Script(await r.text());
 r=await worker.fetch(req('/studio/workspace/api/auth/login','POST',{email:'verified@example.invalid',password:pass}),env);assert.equal(r.status,200);const cookie=r.headers.get('set-cookie').split(';')[0];
 r=await worker.fetch(req('/studio/workspace/api/me','GET',null,{Cookie:cookie}),env);assert.equal(r.status,200);const user=await r.json();assert.equal(user.id,'verified');
 r=await worker.fetch(req('/studio/workspace/api/auth/logout','POST',{}, {Cookie:cookie,'X-CSRF-Token':user.csrf}),env);assert.equal(r.status,200);
});
