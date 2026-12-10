// Isolated integration check; Node.js >= 22.5 with node:sqlite required.
// No Cloudflare bindings, remote DB, real email provider or live accounts are used.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import worker from '../infrastructure/cloudflare/worker-template/src/index.mjs';
const db = new DatabaseSync(':memory:');
for (const file of ['../migrations/0001_qabs_core.sql','../migrations/0002_auth_action_tokens.sql']) db.exec(readFileSync(new URL(file,import.meta.url),'utf8'));
class Query {
  constructor(sql) { this.sql=sql; this.args=[]; }
  bind(...args) { this.args=args; return this; }
  async first() { return db.prepare(this.sql).get(...this.args) || null; }
  async all() { return {results:db.prepare(this.sql).all(...this.args)}; }
  async run() { return {meta:db.prepare(this.sql).run(...this.args)}; }
}
const DB={prepare: sql=>new Query(sql), async batch(statements) { db.exec('BEGIN'); try { const results=[]; for(const statement of statements) results.push(/\bRETURNING\b/i.test(statement.sql)?await statement.all():await statement.run()); db.exec('COMMIT'); return results; } catch(e) { db.exec('ROLLBACK'); throw e; } }};
const origin='https://preview.example.test';
const env={DB, APP_ENV:'preview', AUTH_FLOWS_ENABLED:'true', APP_ORIGIN:origin, RESEND_API_KEY:'re_synthetic_only', MAIL_FROM:'test@example.test'};
let mails=[],mailFailure=false,passed=0,ip=0;
const realFetch=globalThis.fetch;
globalThis.fetch=async (url,options)=>{assert.equal(url,'https://api.resend.com/emails');mails.push(JSON.parse(options.body));return mailFailure?new Response('{}',{status:500}):Response.json({id:'synthetic-email-id'});};
async function req(path,{method='GET',body,cookie,csrf,from=origin,environment=env}={}) {
  const headers={Origin:from,'CF-Connecting-IP':`192.0.2.${++ip%250+1}`};
  if(body!==undefined)headers['Content-Type']='application/json';if(cookie)headers.Cookie=cookie;if(csrf)headers['X-CSRF-Token']=csrf;
  const response=await worker.fetch(new Request(`${origin}/studio/api${path}`,{method,headers,body:body===undefined?undefined:JSON.stringify(body)}),environment);
  return {status:response.status,body:await response.json(),cookie:response.headers.get('set-cookie')?.split(';')[0]};
}
function expect(label,value){assert.ok(value,label);passed++;console.log(`PASS ${label}`)}
const post=(path,body,options={})=>req(path,{...options,method:'POST',body});
const token=(kind)=>{const m=mails.at(-1)?.text.match(new RegExp(`${kind}/([a-f0-9]{64})`));assert.ok(m,`missing ${kind} mock token`);return m[1];};
const pwd='test-password-123!';
const login=(email,password=pwd)=>post('/auth/login',{email,password});
const register=(email)=>post('/auth/register',{email,password:pwd,displayName:'Test Person'});
try {
  for(const e of [{...env,AUTH_FLOWS_ENABLED:'false'},{...env,APP_ENV:'production'}]) {
    expect('register is disabled outside explicitly enabled preview',(await registerDisabled(e)).status===503);
    expect('recovery is disabled outside explicitly enabled preview',(await post('/auth/password/forgot',{email:'x@example.test'},{environment:e})).status===503);
  }
  async function registerDisabled(environment){return post('/auth/register',{email:'x@example.test',password:pwd,displayName:'Test Person'},{environment});}
  const a='alpha@example.test',b='bravo@example.test';
  const registration=await register(a); expect('register pending and reports verification required', registration.status===202&&registration.body.verificationRequired===true);
  expect('pending cannot log in', (await login(a)).status===401);
  const verifyToken=token('verify-email');
  expect('verification rejects wrong origin',(await post('/auth/verify-email',{token:verifyToken},{from:'https://attacker.example.test'})).status===403);
  expect('verification succeeds',(await post('/auth/verify-email',{token:verifyToken})).status===200);
  expect('verification token single use',(await post('/auth/verify-email',{token:verifyToken})).status===400);
  expect('preverification password cannot log in',(await login(a)).status===401);
  const setupToken=token('reset-password');
  expect('mailbox owner sets password',(await post('/auth/password/reset',{token:setupToken,password:pwd})).status===200);
  expect('setup token single use',(await post('/auth/password/reset',{token:setupToken,password:pwd})).status===400);
  let ar=await login(a);expect('verified owner can log in',ar.status===200);
  const ca=ar.cookie;const profile=await req('/auth/me',{cookie:ca});expect('verified session profile',profile.status===200&&profile.body.role==='customer');
  expect('missing CSRF rejected',(await post('/auth/logout',{}, {cookie:ca})).status===403);
  const draft=await post('/store-drafts',{name:'Synthetic Alpha Store'},{cookie:ca,csrf:profile.body.csrfToken});expect('owner creates draft',draft.status===201);
  expect('second registration accepted',(await register(b)).status===202);const vb=token('verify-email');
  db.prepare("UPDATE auth_action_tokens SET expires_at='2000-01-01T00:00:00.000Z' WHERE purpose='email_verification' AND user_id=(SELECT id FROM users WHERE email=?)").run(b);
  expect('expired verification token rejected',(await post('/auth/verify-email',{token:vb})).status===400);
  await register(b);expect('new verification token accepted',(await post('/auth/verify-email',{token:token('verify-email')})).status===200);
  expect('second user sets password',(await post('/auth/password/reset',{token:token('reset-password'),password:pwd})).status===200);
  const cb=(await login(b)).cookie, pb=await req('/auth/me',{cookie:cb});
  expect('other customer cannot list draft',(await req('/store-drafts',{cookie:cb})).body.stores.length===0);
  expect('other customer cannot edit draft',(await req(`/store-drafts/${draft.body.store.id}`,{method:'PATCH',body:{name:'Hijacked'},cookie:cb,csrf:pb.body.csrfToken})).status===404);
  expect('customer cannot access admin queue',(await req('/admin/store-reviews',{cookie:cb})).status===403);
  const forgot=await post('/auth/password/forgot',{email:a}); expect('forgot password accepted',forgot.status===202&&forgot.body.accepted===true);
  const expired=token('reset-password'); db.prepare("UPDATE auth_action_tokens SET expires_at='2000-01-01T00:00:00.000Z' WHERE purpose='password_reset' AND user_id=(SELECT id FROM users WHERE email=?)").run(a);
  expect('expired reset token rejected',(await post('/auth/password/reset',{token:expired,password:'different-password-123!'})).status===400);
  await post('/auth/password/forgot',{email:a}); const reset=token('reset-password');
  const resetResult=await post('/auth/password/reset',{token:reset,password:'different-password-123!'}); expect('password reset succeeds',resetResult.status===200&&resetResult.body.passwordChanged===true);
  expect('reset revokes previous sessions',(await req('/me',{cookie:ca})).status===401);
  expect('old password denied',(await login(a)).status===401);
  expect('new password accepted',(await login(a,'different-password-123!')).status===200);
  mailFailure=true;const priorError=console.error;console.error=()=>{};
  const known=await post('/auth/password/forgot',{email:a}),unknown=await post('/auth/password/forgot',{email:'missing@example.test'});
  const knownReg=await register(a),unknownReg=await register('new@example.test');console.error=priorError;
  expect('mail failure does not expose account via recovery status',known.status===202&&unknown.status===202&&JSON.stringify(known.body)===JSON.stringify(unknown.body));
  expect('mail failure does not expose account via registration status',knownReg.status===202&&unknownReg.status===202&&JSON.stringify(knownReg.body)===JSON.stringify(unknownReg.body));
  expect('failed mail token invalidated',Boolean(db.prepare("SELECT invalidated_at FROM auth_action_tokens WHERE user_id=(SELECT id FROM users WHERE email=?) AND purpose='email_verification' ORDER BY rowid DESC LIMIT 1").get('new@example.test')?.invalidated_at));
  console.log(`PASS ${passed} isolated checks; SQLite adapter and mocked email only`);
} finally {globalThis.fetch=realFetch; db.close();}
