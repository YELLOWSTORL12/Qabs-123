import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {recoveryAuth} from '../../infrastructure/cloudflare/workers/qabs-digital-portal-staging/recovery-auth.mjs';
const token='a'.repeat(64),proof=createHash('sha256').update(token).digest('hex');
function fixture(options={}) {
 const db=new DatabaseSync(':memory:');db.exec(readFileSync(new URL('./schema-fixture.sql',import.meta.url),'utf8'));
 db.prepare("INSERT INTO users(id,email,password_hash,salt,iterations,role,email_verified,created_at) VALUES('u','test@example.invalid','old','salt',1,'client',1,'today')").run();
 db.prepare("INSERT INTO users(id,email,password_hash,salt,iterations,role,email_verified,created_at) VALUES('v','other@example.invalid','other','salt',1,'client',1,'today')").run();
 db.prepare("INSERT INTO sessions(hash,user_id,csrf,expires_at) VALUES('session-u','u','csrf',5000),('session-v','v','csrf',5000)").run();
 db.prepare("INSERT INTO password_reset_tokens(token_hash,user_id,created_at,expires_at) VALUES(?,'u',1,1001),('another-proof','u',1,5000)").run(proof);
 db.prepare("INSERT INTO mfa_challenges(token_hash,user_id,csrf_hash,version,password_hash,expires_at) VALUES('mfa','u','csrf',1,'old',5000)").run();
 db.prepare("INSERT INTO mfa_challenges(token_hash,user_id,csrf_hash,version,password_hash,expires_at) VALUES('mfa-v','v','csrf',1,'other',5000)").run();
 db.prepare("INSERT INTO mfa_setups(user_id,id,session_hash,password_hash,secret,iv,expires_at) VALUES('u','setup','session','old','x','y',5000)").run();
 db.prepare("INSERT INTO mfa_setups(user_id,id,session_hash,password_hash,secret,iv,expires_at) VALUES('v','setup-v','session-v','other','x','y',5000)").run();
 let clockCalls=0;
 const DB={
  prepare(sql){return {bind(...args){return {
   async first(){return db.prepare(sql).get(...args)??null},
   async run(){return {meta:{changes:Number(db.prepare(sql).run(...args).changes)}}}
  }}}},
  async batch(stmts){db.exec('BEGIN');try{let r=[];for(let s of stmts)r.push(await s.run());db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}}
 };
 const env={DB,PASSWORD_RECOVERY_ENABLED:'true',EMAIL_LOGIN_ENABLED:'true',RESEND_API_KEY:'fake',MAIL_FROM:'test@example.invalid'};
 const h={fail:(m,status=400)=>{throw Object.assign(new Error(m),{status})},json:(d,s=200,headers={})=>Response.json(d,{status:s,headers}),keys:b=>b,read:r=>r.json(),rate:async()=>{},rand:()=>token,hash:async s=>createHash('sha256').update(s).digest('hex'),clock:()=>options.alreadyExpired?2000:options.expiryRace?(clockCalls++===0?1000:1002):1000,digest:async()=>{if(options.tokenRemoved) db.prepare('DELETE FROM password_reset_tokens WHERE token_hash=?').run(proof);return 'new-synthetic-hash'},hex:b=>Buffer.from(b).toString('hex'),ITER:1};
 const req=()=>new Request('https://example.invalid',{method:'POST',body:JSON.stringify({token,password:'long-enough-password'})});
 return {db,env,h,req};
}
const count=(db,table,user='u')=>db.prepare(`SELECT COUNT(*) n FROM ${table} WHERE user_id=?`).get(user).n;
test('reset refuses expired-in-flight token without deleting other auth records',async()=>{const {db,env,h,req}=fixture({expiryRace:true});await assert.rejects(recoveryAuth(req(),env,'/api/auth/password/reset',h),e=>e.status===401);assert.equal(count(db,'mfa_challenges'),1);assert.equal(count(db,'mfa_setups'),1);assert.equal(count(db,'password_reset_tokens'),2);assert.equal(db.prepare('SELECT password_hash FROM users').get().password_hash,'old');db.close()});
test('reset refuses token removed before batch without deleting other auth records',async()=>{const {db,env,h,req}=fixture({tokenRemoved:true});await assert.rejects(recoveryAuth(req(),env,'/api/auth/password/reset',h),e=>e.status===401);assert.equal(count(db,'mfa_challenges'),1);assert.equal(count(db,'mfa_setups'),1);assert.equal(count(db,'password_reset_tokens'),1);db.close()});
test('valid reset changes password and revokes target auth records',async()=>{const {db,env,h,req}=fixture();const result=await recoveryAuth(req(),env,'/api/auth/password/reset',h);assert.equal(result.status,200);assert.equal(db.prepare('SELECT password_hash FROM users').get().password_hash,'new-synthetic-hash');assert.equal(count(db,'mfa_challenges'),0);assert.equal(count(db,'mfa_setups'),0);assert.equal(count(db,'password_reset_tokens'),0);assert.equal(count(db,'sessions'),0);for(const table of ['mfa_challenges','mfa_setups','sessions'])assert.equal(count(db,table,'v'),1);db.close()});

test('already expired token is rejected before writes',async()=>{const {db,env,h,req}=fixture({alreadyExpired:true});await assert.rejects(recoveryAuth(req(),env,'/api/auth/password/reset',h),e=>e.status===401);for(const table of ['mfa_challenges','mfa_setups','sessions'])assert.equal(count(db,table),1);assert.equal(count(db,'password_reset_tokens'),2);db.close()});
