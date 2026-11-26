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
    async run() { db.run(sql,params); return {success:true}; }
  });
  return { prepare: sql => stmt(sql), async batch(list) { db.run('BEGIN'); try { const out=[]; for(const s of list) out.push(await s.all()); db.run('COMMIT'); return out; } catch(e) { db.run('ROLLBACK'); throw e; } } };
}
const origin='https://staging.qabs1.store';
function envFor(DB) { return { DB, DOCUMENTS_R2:{}, RECOVERED_FORMATION:{fetch:async()=>new Response()}, RECOVERED_DASHBOARD:{fetch:async()=>new Response()}, RECOVERED_COMMERCE:{fetch:async()=>new Response()}, QABS_STAGING_ENV:'staging', QABS_STAGING_D1_UUID:'bee3d2a1-def7-4e71-857e-3c21e42f809d', QABS_STAGING_D1_NAME:'qabs-isolated-staging-db-20261110', QABS_STAGING_DOCUMENTS_R2_BUCKET:'qabs-services-documents-phase2-test-20261124' }; }
import { ensureSchema, tenantFor } from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/platform.mjs';
test('synthetic D1 and R2 prevent same-tenant horizontal document access', async () => {
  const sqlite=new SQL.Database(); sqlite.run('PRAGMA foreign_keys=ON'); const DB=makeD1(sqlite), env=envFor(DB);
  const objects=new Map(); let reads=0;
  env.DOCUMENTS_R2={ async put(k,b) {objects.set(k,new Uint8Array(b));}, async get(k) { reads++; const value=objects.get(k); return value ? { body:value } : null; } };
  const a=await signUp(DB,'document-owner-a@example.test','Synthetic-Password-A123!');
  const b=await signUp(DB,'document-owner-b@example.test','Synthetic-Password-B123!');
  await ensureSchema(DB); const tenant=await tenantFor(DB,a.body.user);
  await DB.prepare('INSERT INTO staging_tenant_members(tenant_id,user_id,role,created_at) VALUES (?1,?2,?3,?4)').bind(tenant.tenant_id,b.body.user.id,'customer',new Date().toISOString()).run();
  const cookieA=a.cookie.split(';')[0], cookieB=b.cookie.split(';')[0];
  const issue=async cookie=> { const r=await worker.fetch(new Request(origin+'/api/auth/csrf',{headers:{cookie}}),env); return {token:(await r.json()).csrfToken, cookie:r.headers.get('set-cookie').split(';')[0]}; };
  const csrf=await issue(cookieA), form=new FormData(); form.append('file',new Blob(['synthetic document'],{type:'text/plain'}),'test.txt');
  let r=await worker.fetch(new Request(origin+'/api/platform/documents',{method:'POST',headers:{origin,cookie:cookieA+'; '+csrf.cookie,'x-csrf-token':csrf.token},body:form}),env);
  assert.equal(r.status,201); const {document}=await r.json(); assert.ok(document.id);
  assert.ok([...objects.keys()][0].includes('/'+a.body.user.id+'/'));
  const list=async cookie=>await worker.fetch(new Request(origin+'/api/platform/documents',{headers:{cookie}}),env);
  assert.equal((await (await list(cookieA)).json()).documents.length,1); assert.equal((await (await list(cookieB)).json()).documents.length,0);
  const get=async cookie=>await worker.fetch(new Request(origin+'/api/platform/documents/'+document.id,{headers:{cookie}}),env);
  r=await get(cookieA); assert.equal(r.status,200); assert.equal(await r.text(),'synthetic document'); const before=reads;
  r=await get(cookieB); assert.equal(r.status,403); assert.equal(reads,before,'unauthorized request must not reach R2'); sqlite.close();
});
