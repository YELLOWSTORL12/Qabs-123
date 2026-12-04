// Real PR Worker called locally; experimental SQLite fixture and simulated Resend.
// No network or Cloudflare D1, not a deployment or migration.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from './guarded-auth.mjs';
import {totp} from '../../infrastructure/cloudflare/workers/qabs-digital-portal-staging/security.mjs';
const origin='https://qabs-pilot.example.workers.dev';
const trace=new Map(); let currentPath='';
function record(sql,mode){const key=JSON.stringify([currentPath,sql,mode]);trace.set(key,{path:currentPath,sql,mode})}

function setup(scoped=true){
 const db=new DatabaseSync(':memory:');db.exec(readFileSync(new URL('./fixtures/portal-base.sql',import.meta.url),'utf8'));
 const DB={prepare(sql){return {bind(...args){return {
   async first(){record(sql,'first');return db.prepare(sql).get(...args)??null},
   async all(){record(sql,'all');return {results:db.prepare(sql).all(...args),success:true}},
   async run(){record(sql,'run');const stmt=db.prepare(sql);let results=[];if(/\bRETURNING\b/i.test(sql))results=stmt.all(...args);else stmt.run(...args);const changes=db.prepare('SELECT changes() n').get().n;return {results,success:true,meta:{changes}}}
 }}}},async batch(stmts){db.exec('BEGIN');try{let out=[];for(const s of stmts)out.push(await s.run());db.exec('COMMIT');return out}catch(e){db.exec('ROLLBACK');throw e}}};
 const env={DB,AUTH_TEST_SCOPED_CLEANUP:scoped?'true':undefined,APP_ORIGIN:origin,EMAIL_LOGIN_TEST_RECIPIENT:'person@example.invalid',REGISTRATION_ENABLED:'true',EMAIL_LOGIN_ENABLED:'true',PASSWORD_RECOVERY_ENABLED:'true',EMAIL_CHANGE_ENABLED:'true',RESEND_API_KEY:'synthetic-key-only',MAIL_FROM:'test@example.invalid',ACCOUNT_SECURITY_KEY:'11'.repeat(32)};
 const mails=[];globalThis.fetch=async(url,options)=>{assert.equal(String(url),'https://api.resend.com/emails');mails.push(JSON.parse(options.body));return new Response('{}',{status:200})};
 async function call(path,{method='GET',body,cookie,csrf}={}){currentPath=path;let h={};if(method!=='GET')h={Origin:origin,'Content-Type':'application/json'};if(cookie)h.Cookie=cookie;if(csrf)h['X-CSRF-Token']=csrf;let r=await worker.fetch(new Request(origin+path,{method,headers:h,body:body===undefined?undefined:JSON.stringify(body)}),env);let value=await r.json();return {status:r.status,body:value,cookie:r.headers.get('set-cookie')||''}}
 return {db,mails,call};
}
function getCookie(header,name){const m=header.match(new RegExp(name+'=([a-f0-9]+)'));assert.ok(m,'missing '+name);return name+'='+m[1]}
async function signIn(s,email='person@example.invalid'){
 let a=await s.call('/api/auth/email/start',{method:'POST',body:{email}});assert.equal(a.status,200,JSON.stringify(a.body));let cookie=getCookie(a.cookie,'__Host-qdp_email');let code=s.mails.at(-1).text.match(/\b\d{8}\b/)[0];let b=await s.call('/api/auth/email/verify',{method:'POST',cookie,body:{challenge_id:a.body.challenge_id,code}});assert.equal(b.status,200,JSON.stringify(b.body));return {cookie:getCookie(b.cookie,'__Host-qdp_session'),code,challenge:a.body.challenge_id,emailCookie:cookie};
}

test('single-recipient OTP and session work locally, mock mail',async()=>{let s=setup(),a=await signIn(s);let me=await s.call('/api/me',{cookie:a.cookie});assert.equal(me.status,200);assert.equal(me.body.email,'person@example.invalid');let replay=await s.call('/api/auth/email/verify',{method:'POST',cookie:a.emailCookie,body:{challenge_id:a.challenge,code:a.code}});assert.equal(replay.status,401);s.db.close()});
test('other recipients are rejected before writing SQL or sending mail',async()=>{let s=setup(),before=trace.size;let r=await s.call('/api/auth/email/start',{method:'POST',body:{email:'other@example.invalid'}});assert.equal(r.status,403);assert.equal(s.mails.length,0);assert.equal(trace.size,before);s.db.close()});
test('non-allowlisted password, settings, and store paths are closed',async()=>{let s=setup();for(const path of ['/api/auth/login','/api/auth/password/forgot','/api/settings/email/start','/api/stores','/workspace'])assert.equal((await s.call(path,{method:'POST',body:{}})).status,404);assert.equal(s.mails.length,0);s.db.close()});
test('invalid Origin is rejected before any DB or mail access',async()=>{let s=setup(),before=trace.size;let r=await worker.fetch(new Request(origin+'/api/auth/email/start',{method:'POST',headers:{Origin:'https://attacker.invalid','Content-Type':'application/json'},body:JSON.stringify({email:'person@example.invalid'})}),{APP_ORIGIN:origin,DB:{},RESEND_API_KEY:'synthetic',MAIL_FROM:'test@example.invalid',EMAIL_LOGIN_TEST_RECIPIENT:'person@example.invalid'});assert.equal(r.status,403);assert.equal(trace.size,before);assert.equal(s.mails.length,0);s.db.close()});
test('unsafe or incomplete configuration fails closed',async()=>{for(const o of ['https://portal.qabs1.store','http://x.workers.dev','https://x.workers.dev/something']){let r=await worker.fetch(new Request(origin+'/health'),{APP_ORIGIN:o,DB:{},RESEND_API_KEY:'synthetic',MAIL_FROM:'test@example.invalid',EMAIL_LOGIN_TEST_RECIPIENT:'person@example.invalid'});assert.equal(r.status,503)}let r=await worker.fetch(new Request(origin+'/health'),{APP_ORIGIN:origin});assert.equal(r.status,503)});
test('logout requires csrf and invalidates session locally',async()=>{let s=setup(),a=await signIn(s);let me=await s.call('/api/me',{cookie:a.cookie});let no=await s.call('/api/auth/logout',{method:'POST',cookie:a.cookie,body:{}});assert.equal(no.status,403);let yes=await s.call('/api/auth/logout',{method:'POST',cookie:a.cookie,csrf:me.body.csrf,body:{}});assert.equal(yes.status,200);assert.equal((await s.call('/api/me',{cookie:a.cookie})).status,401);s.db.close()});

test('settings read needs session and write stays closed',async()=>{let s=setup();assert.equal((await s.call('/api/settings')).status,401);assert.equal((await s.call('/api/settings',{method:'PUT',body:{}})).status,404);let a=await signIn(s);assert.equal((await s.call('/api/settings',{cookie:a.cookie})).status,200);s.db.close()});

test('read-only requests require authentication and isolate owners',async()=>{let s=setup();assert.equal((await s.call('/api/requests')).status,401);assert.equal((await s.call('/api/requests',{method:'POST',body:{}})).status,404);let a=await signIn(s);let own=s.db.prepare('SELECT id FROM users WHERE email=?').get('person@example.invalid').id;s.db.prepare("INSERT INTO users(id,email,password_hash,salt,iterations,role,email_verified,created_at) VALUES(?,?,?,?,?,'client',1,?)").run('synthetic-other','other@example.invalid','none','none',1,'2026-12-04');let insert=s.db.prepare("INSERT INTO requests(id,owner_id,attempt_id,entity,state,company_name,last_actor,created_at,updated_at) VALUES(?,?,?,'LLC','ZZ',?,?,?,?)");insert.run('own-row',own,'own-attempt','own synthetic',own,'2026-12-04','2026-12-04');insert.run('other-row','synthetic-other','other-attempt','other synthetic','synthetic-other','2026-12-04','2026-12-04');let r=await s.call('/api/requests',{cookie:a.cookie});assert.equal(r.status,200);assert.deepEqual(r.body.requests.map(x=>x.id),['own-row']);s.db.close()});

test('MFA account requires valid second factor before email login obtains a session',async()=>{let s=setup();let a=await signIn(s),me=await s.call('/api/me',{cookie:a.cookie});assert.equal((await s.call('/api/auth/logout',{method:'POST',cookie:a.cookie,csrf:me.body.csrf,body:{}})).status,200);let id=s.db.prepare('SELECT id FROM users WHERE email=?').get('person@example.invalid').id;const encoder=new TextEncoder(),iv=crypto.getRandomValues(new Uint8Array(12)),key=await crypto.subtle.importKey('raw',new Uint8Array(32).fill(0x11),'AES-GCM',false,['encrypt']);let cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:encoder.encode('qabs-mfa-v1|'+id)},key,encoder.encode('JBSWY3DPEHPK3PXP'));s.db.prepare('INSERT INTO account_mfa(user_id,enabled,version,secret,iv,updated_at) VALUES(?,1,1,?,?,?)').run(id,Buffer.from(cipher).toString('hex'),Buffer.from(iv).toString('hex'),1);let start=await s.call('/api/auth/email/start',{method:'POST',body:{email:'person@example.invalid'}});assert.equal(start.status,200);let code=s.mails.at(-1).text.match(/\b\d{8}\b/)[0];let result=await s.call('/api/auth/email/verify',{method:'POST',cookie:getCookie(start.cookie,'__Host-qdp_email'),body:{challenge_id:start.body.challenge_id,code}});assert.equal(result.status,200);assert.equal(result.body.mfaRequired,true);assert.ok(!result.cookie.includes('__Host-qdp_session='));let mfaCookie=getCookie(result.cookie,'__Host-qdp_mfa');assert.equal((await s.call('/api/me')).status,401);let invalid=await s.call('/api/auth/mfa/verify',{method:'POST',cookie:mfaCookie,body:{code:'not-a-code',csrf:result.body.csrf}});assert.notEqual(invalid.status,200);let good=await s.call('/api/auth/mfa/verify',{method:'POST',cookie:mfaCookie,body:{code:await totp('JBSWY3DPEHPK3PXP',Math.floor(Date.now()/30000)),csrf:result.body.csrf}});assert.equal(good.status,200,JSON.stringify(good.body));let sc=getCookie(good.cookie,'__Host-qdp_session');assert.equal((await s.call('/api/me',{cookie:sc})).status,200);let replay=await s.call('/api/auth/mfa/verify',{method:'POST',cookie:mfaCookie,body:{code:await totp('JBSWY3DPEHPK3PXP',Math.floor(Date.now()/30000)),csrf:result.body.csrf}});assert.notEqual(replay.status,200);s.db.close()});

test('email cleanup only affects expired challenges for target email',async()=>{
 const s=setup(),now=Math.floor(Date.now()/1000),insert=s.db.prepare("INSERT INTO email_login_challenges(id,email,proof_hash,browser_hash,created_at,expires_at,attempts,status) VALUES(?,?,?,?,?,?,0,'sent')");
 insert.run('old-other','other@example.invalid','proof','browser',now-200000,now-180000);
 insert.run('old-own','person@example.invalid','proof','browser',now-200000,now-180000);
 insert.run('live-own','person@example.invalid','proof','browser',now-2000,now+600);
 const result=await s.call('/api/auth/email/start',{method:'POST',body:{email:'person@example.invalid'}});assert.equal(result.status,200);
 const has=id=>s.db.prepare('SELECT COUNT(*) AS n FROM email_login_challenges WHERE id=?').get(id).n;
 assert.equal(has('old-other'),1);assert.equal(has('old-own'),0);assert.equal(has('live-own'),1);s.db.close();
});
test('MFA cleanup only affects expired challenges for target account',async()=>{
 const s=setup(),a=await signIn(s),me=await s.call('/api/me',{cookie:a.cookie});assert.equal((await s.call('/api/auth/logout',{method:'POST',cookie:a.cookie,csrf:me.body.csrf,body:{}})).status,200);
 const id=s.db.prepare('SELECT id FROM users WHERE email=?').get('person@example.invalid').id;
 s.db.prepare("INSERT INTO users(id,email,password_hash,salt,iterations,role,email_verified,created_at) VALUES(?,?,?,?,?,'client',1,?)").run('other','other@example.invalid','none','none',1,'2026-12-04');
 s.db.prepare('INSERT INTO account_mfa(user_id,enabled,version,secret,iv,updated_at) VALUES(?,1,1,?,?,?)').run(id,'irrelevant','irrelevant',1);
 const now=Math.floor(Date.now()/1000),add=s.db.prepare('INSERT INTO mfa_challenges(token_hash,user_id,csrf_hash,version,password_hash,expires_at) VALUES(?,?,?,?,?,?)');
 add.run('old-other','other','csrf',1,'ph',now-180000);add.run('old-own',id,'csrf',1,'ph',now-180000);add.run('live-own',id,'csrf',1,'ph',now+600);
 const start=await s.call('/api/auth/email/start',{method:'POST',body:{email:'person@example.invalid'}});assert.equal(start.status,200);const code=s.mails.at(-1).text.match(/\b\d{8}\b/)[0];
 const v=await s.call('/api/auth/email/verify',{method:'POST',cookie:getCookie(start.cookie,'__Host-qdp_email'),body:{challenge_id:start.body.challenge_id,code}});assert.equal(v.status,200);assert.equal(v.body.mfaRequired,true);
 const has=id=>s.db.prepare('SELECT COUNT(*) AS n FROM mfa_challenges WHERE token_hash=?').get(id).n;
 assert.equal(has('old-other'),1);assert.equal(has('old-own'),0);assert.equal(has('live-own'),1);s.db.close();
});

test('email cleanup respects the 100-row limit and preserves other users',async()=>{
 const s=setup(),now=Math.floor(Date.now()/1000),insert=s.db.prepare("INSERT INTO email_login_challenges(id,email,proof_hash,browser_hash,created_at,expires_at,attempts,status) VALUES(?,?,?,?,?,?,0,'sent')");
 for(let i=0;i<103;i++)insert.run('old-own-'+i,'person@example.invalid','proof','browser',now-200000,now-180000);
 insert.run('old-other','other@example.invalid','proof','browser',now-200000,now-180000);
 const r=await s.call('/api/auth/email/start',{method:'POST',body:{email:'person@example.invalid'}});assert.equal(r.status,200);
 assert.equal(s.db.prepare("SELECT count(*) n FROM email_login_challenges WHERE id LIKE 'old-own-%'").get().n,3);
 assert.equal(s.db.prepare("SELECT count(*) n FROM email_login_challenges WHERE id='old-other'").get().n,1);s.db.close();
});
test('MFA cleanup respects the 100-row limit and preserves other users',async()=>{
 const s=setup(),a=await signIn(s),me=await s.call('/api/me',{cookie:a.cookie});assert.equal((await s.call('/api/auth/logout',{method:'POST',cookie:a.cookie,csrf:me.body.csrf,body:{}})).status,200);
 const id=s.db.prepare('SELECT id FROM users WHERE email=?').get('person@example.invalid').id;
 s.db.prepare("INSERT INTO users(id,email,password_hash,salt,iterations,role,email_verified,created_at) VALUES(?,?,?,?,?,'client',1,?)").run('other','other@example.invalid','none','none',1,'2026-12-04');
 s.db.prepare('INSERT INTO account_mfa(user_id,enabled,version,secret,iv,updated_at) VALUES(?,1,1,?,?,?)').run(id,'irrelevant','irrelevant',1);
 const now=Math.floor(Date.now()/1000),insert=s.db.prepare('INSERT INTO mfa_challenges(token_hash,user_id,csrf_hash,version,password_hash,expires_at) VALUES(?,?,?,?,?,?)');
 for(let i=0;i<103;i++)insert.run('old-own-'+i,id,'csrf',1,'ph',now-180000);insert.run('old-other','other','csrf',1,'ph',now-180000);
 const st=await s.call('/api/auth/email/start',{method:'POST',body:{email:'person@example.invalid'}});assert.equal(st.status,200);const code=s.mails.at(-1).text.match(/\b\d{8}\b/)[0];
 const v=await s.call('/api/auth/email/verify',{method:'POST',cookie:getCookie(st.cookie,'__Host-qdp_email'),body:{challenge_id:st.body.challenge_id,code}});assert.equal(v.status,200);assert.equal(v.body.mfaRequired,true);
 assert.equal(s.db.prepare("SELECT count(*) n FROM mfa_challenges WHERE token_hash LIKE 'old-own-%'").get().n,3);
 assert.equal(s.db.prepare("SELECT count(*) n FROM mfa_challenges WHERE token_hash='old-other'").get().n,1);s.db.close();
});


test('default email cleanup keeps original global behavior',async()=>{
 const s=setup(false),now=Math.floor(Date.now()/1000),q=s.db.prepare("INSERT INTO email_login_challenges(id,email,proof_hash,browser_hash,created_at,expires_at,attempts,status) VALUES(?,?,?,?,?,?,0,'sent')");
 q.run('old-other','other@example.invalid','proof','browser',now-200000,now-180000);
 const r=await s.call('/api/auth/email/start',{method:'POST',body:{email:'person@example.invalid'}});assert.equal(r.status,200);
 assert.equal(s.db.prepare("SELECT count(*) n FROM email_login_challenges WHERE id='old-other'").get().n,0);s.db.close();
});

test('default MFA cleanup keeps original global behavior',async()=>{
 const s=setup(false),a=await signIn(s),me=await s.call('/api/me',{cookie:a.cookie});assert.equal((await s.call('/api/auth/logout',{method:'POST',cookie:a.cookie,csrf:me.body.csrf,body:{}})).status,200);
 const id=s.db.prepare('SELECT id FROM users WHERE email=?').get('person@example.invalid').id;
 s.db.prepare("INSERT INTO users(id,email,password_hash,salt,iterations,role,email_verified,created_at) VALUES(?,?,?,?,?,'client',1,?)").run('other','other@example.invalid','none','none',1,'2026-12-04');
 s.db.prepare('INSERT INTO account_mfa(user_id,enabled,version,secret,iv,updated_at) VALUES(?,1,1,?,?,?)').run(id,'irrelevant','irrelevant',1);
 const now=Math.floor(Date.now()/1000),add=s.db.prepare('INSERT INTO mfa_challenges(token_hash,user_id,csrf_hash,version,password_hash,expires_at) VALUES(?,?,?,?,?,?)');
 add.run('old-other','other','csrf',1,'ph',now-180000);add.run('old-own',id,'csrf',1,'ph',now-180000);add.run('live-own',id,'csrf',1,'ph',now+600);
 const start=await s.call('/api/auth/email/start',{method:'POST',body:{email:'person@example.invalid'}});assert.equal(start.status,200);const code=s.mails.at(-1).text.match(/\b\d{8}\b/)[0];
 const v=await s.call('/api/auth/email/verify',{method:'POST',cookie:getCookie(start.cookie,'__Host-qdp_email'),body:{challenge_id:start.body.challenge_id,code}});assert.equal(v.status,200);assert.equal(v.body.mfaRequired,true);
 const has=id=>s.db.prepare('SELECT COUNT(*) AS n FROM mfa_challenges WHERE token_hash=?').get(id).n;
 assert.equal(has('old-other'),0);assert.equal(has('old-own'),0);assert.equal(has('live-own'),1);s.db.close();
});

