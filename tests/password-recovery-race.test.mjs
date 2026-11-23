import test from 'node:test';
import assert from 'node:assert/strict';
import { recoveryAuth } from '../infrastructure/cloudflare/workers/qabs-digital-portal-staging/recovery-auth.mjs';

let DatabaseSync;
try { ({DatabaseSync} = await import('node:sqlite')); } catch {}
const opts = { skip: !DatabaseSync && 'node:sqlite requires Node 22+' };
function fixture(race) {
  const db=new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE users(id TEXT,email TEXT,password_hash TEXT,salt TEXT,iterations INTEGER,email_verified INTEGER);
  CREATE TABLE password_reset_tokens(token_hash TEXT,user_id TEXT,expires_at INTEGER);
  CREATE TABLE sessions(user_id TEXT); CREATE TABLE email_login_challenges(email TEXT); CREATE TABLE google_auth_challenges(user_id TEXT);
  CREATE TABLE mfa_challenges(user_id TEXT); CREATE TABLE mfa_setups(user_id TEXT);
  INSERT INTO users VALUES('u1','a@example.test','old','salt',1,0);
  INSERT INTO password_reset_tokens VALUES('proof','u1',2000);
  INSERT INTO sessions VALUES('u1'); INSERT INTO mfa_challenges VALUES('u1'); INSERT INTO mfa_setups VALUES('u1');`);
  const wrapper={prepare(sql){return {bind(...args){return {sql,args,async first(){return db.prepare(sql).get(...args) || null;}};}};},async batch(stmts){
    if(race){db.exec("DELETE FROM password_reset_tokens WHERE token_hash='proof'; INSERT INTO password_reset_tokens VALUES('new-proof','u1',2000);");}
    db.exec('BEGIN');try {const out=stmts.map(s=>({meta:{changes:Number(db.prepare(s.sql).run(...s.args).changes)}}));db.exec('COMMIT');return out;} catch(e){db.exec('ROLLBACK');throw e;}
  }};
  const req=new Request('https://preview.example.test/studio/api/auth/password/reset',{method:'POST',body:JSON.stringify({token:'a'.repeat(64),password:'strong-test-password'})});
  const env={DB:wrapper,PASSWORD_RECOVERY_ENABLED:'true',EMAIL_LOGIN_ENABLED:'true',RESEND_API_KEY:'test-key',MAIL_FROM:'test@example.test'};
  const h={fail:(msg,status=400)=>{throw Object.assign(new Error(msg),{status})},json:(obj,status=200)=>({obj,status}),keys:x=>x,read:r=>r.json(),rate:async()=>{},hash:async()=> 'proof',clock:()=>1000,digest:async()=> 'new-hash',hex:()=> 'new-salt',ITER:10};
  return {db,req,env,h};
}
test('stale recovery token cannot remove newer tokens or MFA state',opts,async()=>{
 const {db,req,env,h}=fixture(true);
 await assert.rejects(recoveryAuth(req,env,'/api/auth/password/reset',h),e=>e.status===401);
 assert.equal(db.prepare('SELECT password_hash FROM users').get().password_hash,'old');
 for(const table of ['sessions','mfa_challenges','mfa_setups','password_reset_tokens']) assert.equal(db.prepare(`SELECT count(*) n FROM ${table}`).get().n,1,table);
 assert.equal(db.prepare('SELECT token_hash FROM password_reset_tokens').get().token_hash,'new-proof');db.close();
});
test('valid recovery revokes old sessions, MFA challenges and reset tokens',opts,async()=>{
 const {db,req,env,h}=fixture(false);db.exec("INSERT INTO password_reset_tokens VALUES('second','u1',2000)");
 const result=await recoveryAuth(req,env,'/api/auth/password/reset',h);assert.equal(result.status,200);
 assert.equal(db.prepare('SELECT password_hash FROM users').get().password_hash,'new-hash');
 for(const table of ['sessions','mfa_challenges','mfa_setups','password_reset_tokens']) assert.equal(db.prepare(`SELECT count(*) n FROM ${table}`).get().n,0,table);db.close();
});

test('both recovery copies guard sensitive cleanup and invalidate the used token last', async () => {
  const {readFile} = await import('node:fs/promises');
  const canonical=await readFile(new URL('../infrastructure/cloudflare/workers/qabs-digital-portal-staging/recovery-auth.mjs',import.meta.url),'utf8');
  const deployedSnapshot=await readFile(new URL('../infrastructure/cloudflare/workers/qabs-recovered-dashboard-staging-20261110/dashboard/recovery-auth.mjs',import.meta.url),'utf8');
  assert.equal(canonical,deployedSnapshot);
  for (const table of ['mfa_challenges','mfa_setups']) assert.match(canonical,new RegExp(`DELETE FROM ${table} WHERE user_id=\\? AND EXISTS\\(SELECT 1 FROM password_reset_tokens`));
  assert.match(canonical,/DELETE FROM password_reset_tokens WHERE user_id=\? AND token_hash<>\? AND EXISTS/);
  assert.match(canonical,/DELETE FROM password_reset_tokens WHERE token_hash=\? AND user_id=\? AND expires_at>\?/);
});
