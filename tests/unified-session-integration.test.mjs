import test from 'node:test';
import assert from 'node:assert/strict';
import initSqlJs from 'sql.js';
import { createRequire } from 'node:module';
import worker from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/entrypoint.mjs';
import { currentUser } from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/auth.mjs';
const require = createRequire(import.meta.url);
const SQL = await initSqlJs({ locateFile: f => require.resolve('sql.js/dist/' + f) });
function makeD1(db) {
  const stmt = (sql, params = []) => ({
    bind(...p) { return stmt(sql, p); },
    async first() { const s=db.prepare(sql); try { s.bind(params); return s.step() ? s.getAsObject() : null; } finally { s.free(); } },
    async all() { const s=db.prepare(sql), rows=[]; try { s.bind(params); while(s.step()) rows.push(s.getAsObject()); return { results: rows, success: true }; } finally { s.free(); } },
    async run() { db.run(sql,params); return {success:true}; }
  });
  return { prepare: sql => stmt(sql), async batch(list) { db.run('BEGIN'); try { const out=[]; for(const s of list) out.push(await s.all()); db.run('COMMIT'); return out; } catch(e) { db.run('ROLLBACK'); throw e; } } };
}
const origin='https://staging.qabs1.store';
function envFor(DB) { return { DB, DOCUMENTS_R2:{}, RECOVERED_FORMATION:{fetch:async()=>new Response()}, RECOVERED_DASHBOARD:{fetch:async()=>new Response()}, RECOVERED_COMMERCE:{fetch:async()=>new Response()}, QABS_STAGING_ENV:'staging', QABS_STAGING_D1_UUID:'bee3d2a1-def7-4e71-857e-3c21e42f809d', QABS_STAGING_D1_NAME:'qabs-isolated-staging-db-20261110', QABS_STAGING_DOCUMENTS_R2_BUCKET:'qabs-services-documents-phase2-test-20261124' }; }
test('synthetic signup, session-bound CSRF, legacy adapter and logout', async () => {
  const db=new SQL.Database(); db.run('PRAGMA foreign_keys=ON'); const DB=makeD1(db), env=envFor(DB);
  const signupBody=JSON.stringify({email:'synthetic@example.test',password:'Synthetic-Password-123!'});
  let response=await worker.fetch(new Request(origin+'/api/auth/signup',{method:'POST',headers:{origin,'content-type':'application/json'},body:signupBody}),env);
  assert.equal(response.status,403);
  response=await worker.fetch(new Request(origin+'/api/auth/csrf'),env); let csrf=(await response.json()).csrfToken; let csrfCookie=response.headers.get('set-cookie').split(';')[0];
  response=await worker.fetch(new Request(origin+'/api/auth/signup',{method:'POST',headers:{origin,'content-type':'application/json',cookie:csrfCookie,'x-csrf-token':csrf},body:signupBody}),env);
  assert.equal(response.status,200); const cookie=response.headers.get('set-cookie'); assert.match(cookie,/^__Host-qabs_session=/); assert.match(cookie,/HttpOnly/); assert.match(cookie,/SameSite=Lax/); const session=cookie.split(';')[0];
  const old=await worker.fetch(new Request(origin+'/api/auth/logout',{method:'POST',headers:{origin,cookie:session+'; '+csrfCookie,'x-csrf-token':csrf}}),env); assert.equal(old.status,403);
  const legacy=session.replace('__Host-qabs_session=','qabs_staging_session=');
  assert.equal((await currentUser(DB,new Request(origin,{headers:{cookie:legacy}}))).email,'synthetic@example.test');
  const badPreferred='__Host-qabs_session=invalid; '+legacy;
  assert.equal(await currentUser(DB,new Request(origin,{headers:{cookie:badPreferred}})),null);
  response=await worker.fetch(new Request(origin+'/api/auth/csrf',{headers:{cookie:session}}),env); csrf=(await response.json()).csrfToken; csrfCookie=response.headers.get('set-cookie').split(';')[0];
  response=await worker.fetch(new Request(origin+'/api/auth/me',{headers:{cookie:session}}),env); assert.equal((await response.json()).user.email,'synthetic@example.test');
  response=await worker.fetch(new Request(origin+'/api/auth/logout',{method:'POST',headers:{origin,cookie:session+'; '+legacy+'; '+csrfCookie,'x-csrf-token':csrf}}),env);
  assert.equal(response.status,200); assert.match(response.headers.get('set-cookie'),/__Host-qabs_session=;/); assert.match(response.headers.get('set-cookie'),/qabs_staging_session=;/);
  assert.equal(await currentUser(DB,new Request(origin,{headers:{cookie:session}})),null);
  response=await worker.fetch(new Request(origin+'/api/auth/csrf'),env); csrf=(await response.json()).csrfToken; csrfCookie=response.headers.get('set-cookie').split(';')[0];
  response=await worker.fetch(new Request(origin+'/api/auth/login',{method:'POST',headers:{origin,'content-type':'application/json',cookie:csrfCookie,'x-csrf-token':csrf},body:signupBody}),env);
  assert.equal(response.status,200); const newSession=response.headers.get('set-cookie').split(';')[0]; assert.notEqual(newSession,session);
  response=await worker.fetch(new Request(origin+'/api/auth/me',{headers:{cookie:newSession}}),env); assert.equal((await response.json()).user.email,'synthetic@example.test');
  db.close();
});
