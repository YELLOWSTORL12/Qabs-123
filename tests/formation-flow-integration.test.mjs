import test from 'node:test';
import assert from 'node:assert/strict';
import initSqlJs from 'sql.js';
import { createRequire } from 'node:module';
import worker from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/entrypoint.mjs';
import { currentUser, signUp } from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/auth.mjs';
const require = createRequire(import.meta.url);
const SQL = await initSqlJs({ locateFile: f => require.resolve('sql.js/dist/' + f) });
function makeD1(db) {
  const stmt = (sql, params = []) => ({
    bind(...p) { return stmt(sql, p); },
    async first() { const s=db.prepare(sql); try { s.bind(params); return s.step() ? s.getAsObject() : null; } finally { s.free(); } },
    async all() { const s=db.prepare(sql), rows=[]; try { s.bind(params); while(s.step()) rows.push(s.getAsObject()); return { results: rows, success: true }; } finally { s.free(); } },
    async run() { db.run(sql,params); return {success:true, meta: {changes: db.getRowsModified()}}; }
  });
  return { prepare: sql => stmt(sql), async batch(list) { db.run('BEGIN'); try { const out=[]; for(const s of list) out.push(await s.all()); db.run('COMMIT'); return out; } catch(e) { db.run('ROLLBACK'); throw e; } } };
}
const origin='https://staging.qabs1.store';
function envFor(DB) { return { DB, DOCUMENTS_R2:{}, RECOVERED_FORMATION:{fetch:async()=>new Response()}, RECOVERED_DASHBOARD:{fetch:async()=>new Response()}, RECOVERED_COMMERCE:{fetch:async()=>new Response()}, QABS_STAGING_ENV:'staging', QABS_STAGING_D1_UUID:'bee3d2a1-def7-4e71-857e-3c21e42f809d', QABS_STAGING_D1_NAME:'qabs-isolated-staging-db-20261110', QABS_STAGING_DOCUMENTS_R2_BUCKET:'qabs-services-documents-phase2-test-20261124' }; }
test('authenticated formation alias, idempotent draft and submission work with CSRF', async () => {
  const sqlite=new SQL.Database(); sqlite.run('PRAGMA foreign_keys=ON'); const DB=makeD1(sqlite), env=envFor(DB);
  const account=await signUp(DB,'formation-synthetic@example.test','Synthetic-Password-123!'); const session=account.cookie.split(';')[0];
  let r=await worker.fetch(new Request(origin+'/recovered-formation/studio/formation'),env); assert.equal(r.status,401);
  r=await worker.fetch(new Request(origin+'/recovered-formation/studio/formation',{headers:{cookie:session}}),env); assert.equal(r.status,200); const html=await r.text(); assert.match(html,/\/api\/auth\/csrf/); assert.match(html,/x-csrf-token/);
  r=await worker.fetch(new Request(origin+'/api/formation-services/catalog'),env); const catalog=await r.json(); const service=catalog.services.find(x=>x.key==='formation'); assert.ok(service);
  const payload=Object.fromEntries(service.fields.map(f=>[f[0],f[3]?'AA':''])); const draft={service:'formation',payload,attemptId:'synthetic-attempt-001'};
  r=await worker.fetch(new Request(origin+'/api/formation-services/requests',{method:'POST',headers:{origin,cookie:session,'content-type':'application/json'},body:JSON.stringify(draft)}),env);assert.equal(r.status,403);
  r=await worker.fetch(new Request(origin+'/api/auth/csrf',{headers:{cookie:session}}),env); const token=(await r.json()).csrfToken; const csrfCookie=r.headers.get('set-cookie').split(';')[0];
  const post=(path,body)=>worker.fetch(new Request(origin+path,{method:'POST',headers:{origin,cookie:session+'; '+csrfCookie,'x-csrf-token':token,'content-type':'application/json'},body:JSON.stringify(body)}),env);
  r=await post('/api/formation-services/requests',draft);assert.equal(r.status,201);const id=(await r.json()).request.id;
  r=await post('/api/formation-services/requests',draft);assert.equal(r.status,200);assert.equal((await r.json()).replayed,true);
  r=await post('/api/formation-services/requests/'+id+'/submit',{payload});assert.equal(r.status,200);const submitted=await r.json();assert.equal(submitted.request.status,'submitted');assert.equal(submitted.paymentCollected,false);
  r=await worker.fetch(new Request(origin+'/api/formation-services/requests',{headers:{cookie:session}}),env); assert.equal((await r.json()).requests[0].id,id);sqlite.close();
});
