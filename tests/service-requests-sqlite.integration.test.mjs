import test from 'node:test';
import assert from 'node:assert/strict';
// Node 22+ offers built-in SQLite. Node 20 CI skips this local integration test.
let DatabaseSync;
try { ({ DatabaseSync } = await import('node:sqlite')); } catch {}
import { createOperationsHandler } from '../infrastructure/cloudflare/worker-template/src/operations.mjs';
import { storePreviewDraft } from '../infrastructure/cloudflare/worker-template/src/storePreviewPayload.mjs';

test('service request lifecycle against local SQLite and simulated users', { skip: !DatabaseSync }, async () => {
// Private local test database, no Cloudflare connection or real user data.
const sqlite = new DatabaseSync(':memory:');
sqlite.exec(`PRAGMA foreign_keys=ON;
CREATE TABLE users(id TEXT PRIMARY KEY);
CREATE TABLE audit_events(id TEXT PRIMARY KEY,actor_user_id TEXT REFERENCES users(id),action TEXT NOT NULL,resource_type TEXT NOT NULL,resource_id TEXT,outcome TEXT NOT NULL CHECK(outcome IN ('success','denied','failure')),metadata_json TEXT NOT NULL DEFAULT '{}',created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')));
CREATE TABLE service_requests (id TEXT PRIMARY KEY,customer_user_id TEXT NOT NULL REFERENCES users(id),service_key TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','submitted','in_review','needs_information','accepted','rejected','completed','cancelled')),payload_json TEXT NOT NULL DEFAULT '{}',created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')));
INSERT INTO users VALUES ('merchant-a'),('merchant-b'),('admin');`);
let simulateConcurrentReview = false;
const DB = { prepare(sql) { return { bind(...args) { const stmt=sqlite.prepare(sql); return { first: async () => {
  if (simulateConcurrentReview && sql.startsWith('UPDATE service_requests SET') && sql.includes('AND customer_user_id=?')) {
    simulateConcurrentReview = false;
    sqlite.prepare("UPDATE service_requests SET status='in_review', updated_at='2099-01-01' WHERE id=?").run(args[4]);
  }
  return stmt.get(...args) ?? null;
}, all: async () => ({ results: stmt.all(...args) }), run: async () => stmt.run(...args) }; } }; } };
const json = (value, status=200) => new Response(JSON.stringify(value), {status,headers:{'content-type':'application/json'}});
// Deliberately simulated identities: not a test of real cookies, CSRF or login.
const actors={a:{id:'merchant-a',role:'customer'},b:{id:'merchant-b',role:'customer'},admin:{id:'admin',role:'admin'}};
const currentSession=async req=>actors[req.headers.get('x-test-actor')]??null;
const mutationSession=async req=>{ const row=await currentSession(req); return row ? {row} : {error:json({error:'authentication_required'},401)}; };
const handler=createOperationsHandler({json,readJson:req=>req.json(),currentSession,mutationSession});
async function call(method,path,actor,body) {
  const req = new Request('https://local.test'+path,{method,headers:{'content-type':'application/json',...(actor?{'x-test-actor':actor}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
  const res=await handler(req,{DB},path); return {status:res.status,body:await res.json()};
}

  assert.equal((await call('GET','/services/requests',null)).status,401);
  assert.equal((await call('POST','/services/requests',null,{service_key:'store.setup'})).status,401);
  const created=await call('POST','/services/requests','a',{service_key:'store.setup',payload:{plan:'basic',country:'YE'}});
  assert.equal(created.status,201); assert.equal(created.body.request.status,'draft');
  const path='/services/requests/'+created.body.request.id;
  assert.equal((await call('GET',path,'b')).status,404);
  assert.equal((await call('PATCH',path,'b',{status:'submitted'})).status,404);
  assert.equal((await call('GET','/services/requests','b')).body.requests.length,0);
  assert.equal((await call('PATCH',path,'a',{status:'accepted'})).status,403);
  assert.equal((await call('PATCH',path,'a',{service_key:'company.formation'})).status,403);
  const submitted=await call('PATCH',path,'a',{status:'submitted'});
  assert.equal(submitted.status,200); assert.deepEqual(submitted.body.request.payload,{plan:'basic',country:'YE'});
  assert.equal((await call('PATCH',path,'a',{status:'draft'})).status,409);
  assert.equal((await call('PATCH',path,'a',{payload:{plan:'tampered'}})).status,409);
  const reviewed=await call('PATCH',path,'admin',{status:'in_review'});
  assert.equal(reviewed.status,200); assert.equal(reviewed.body.request.status,'in_review');
  assert.equal((await call('PATCH',path,'a',{status:'submitted'})).status,409);
  assert.deepEqual((await call('GET',path,'a')).body.request.payload,{plan:'basic',country:'YE'});
  const wizard = new FormData();
  wizard.append('name', 'متجر تجريبي'); wizard.append('products', 'منتجات ملموسة'); wizard.append('currency', 'YER');
  const mapped = await call('POST', '/services/requests', 'a', storePreviewDraft(wizard));
  assert.equal(mapped.status, 201);
  const loaded = await call('GET', '/services/requests/' + mapped.body.request.id, 'a');
  assert.equal(loaded.body.request.payload.name, 'متجر تجريبي');
  assert.deepEqual(loaded.body.request.payload.products, ['منتجات ملموسة']);
  assert.equal(loaded.body.request.status, 'draft');
  simulateConcurrentReview = true;
  const conflict = await call('PATCH', '/services/requests/' + mapped.body.request.id, 'a', {status:'submitted',payload:{plan:'stale'}});
  assert.equal(conflict.status, 409);
  assert.equal(conflict.body.error, 'service_request_changed');
  const afterConflict = await call('GET', '/services/requests/' + mapped.body.request.id, 'a');
  assert.equal(afterConflict.body.request.status, 'in_review');
  assert.equal(afterConflict.body.request.payload.name, 'متجر تجريبي');
  assert.equal(sqlite.prepare('SELECT count(*) n FROM audit_events').get().n,4);
});
