import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { handleRequest } from '../../apps/staging-journey/worker.mjs';
import { createServiceRequestCoordinator } from '../../services/service-requests/cas.mjs';
import { linkDocumentToServiceRequest } from '../../services/service-request-documents/index.mjs';

class D1Stmt {
  constructor(db, sql) { this.db = db; this.sql = sql; this.args = []; }
  bind(...args) { this.args = args; return this; }
  first() { return this.db.prepare(this.sql).get(...this.args) ?? null; }
  all() { return { results: this.db.prepare(this.sql).all(...this.args) }; }
  run() { return this.db.prepare(this.sql).run(...this.args); }
}
class D1Memory {
  constructor() { this.db = new DatabaseSync(':memory:'); this.db.exec(readFileSync(new URL('../../apps/staging-journey/schema.sql', import.meta.url), 'utf8')); }
  prepare(sql) { return new D1Stmt(this.db, sql); }
}
const ORIGIN = 'https://local.test';
function envFor() {
  const DB = new D1Memory();
  DB.db.prepare('INSERT INTO users (id,email,password_hash,password_salt) VALUES (?,?,?,?)').run('u-member', 'member@example.test', 'x', 'x');
  DB.db.prepare('INSERT INTO tenants (id,name,status) VALUES (?,?,?)').run('t-1', 'Synthetic', 'approved');
  return { DB, APP_ORIGIN: ORIGIN };
}
const member = { id: 'u-member', memberships: [{ tenantId: 't-1', role: 'member' }] };
function request(path, method, body) {
  return new Request(`https://local.test${path}`, { method, headers: { origin: ORIGIN, 'content-type': 'application/json' }, body: JSON.stringify(body) });
}
async function call(env, path, method, body, options = {}) {
  return handleRequest(request(path, method, body), env, { loadPrincipal: async () => member, ...options });
}

async function create(env, coordinator) {
  const response = await call(env, '/api/service-requests', 'POST', { tenantId: 't-1', serviceKey: 'formation', summary: 'synthetic' }, { serviceRequestCoordinator: coordinator });
  assert.equal(response.status, 201);
  return response.json();
}

test('service-request PATCH uses explicit CAS, scoped idempotency, and race-safe winner', async () => {
  const env = envFor();
  const coordinator = createServiceRequestCoordinator();
  const created = await create(env, coordinator);
  const id = created.request.id;
  const patch = (key, revision = created.revision) => call(env, `/api/service-requests/${id}`, 'PATCH', {
    tenantId: 't-1', status: 'submitted', expectedRevision: revision, idempotencyKey: key,
  }, { serviceRequestCoordinator: coordinator });

  const [first, second] = await Promise.all([patch('race-one'), patch('race-two')]);
  assert.deepEqual([first.status, second.status].sort(), [200, 409]);
  const winner = first.status === 200 ? await first.json() : await second.json();
  assert.equal(winner.request.status, 'submitted');
  const replay = await patch('race-one');
  assert.equal(replay.status, 200);
  assert.equal((await replay.json()).replayed, true);
  const conflict = await call(env, `/api/service-requests/${id}`, 'PATCH', {
    tenantId: 't-1', status: 'draft', expectedRevision: created.revision, idempotencyKey: 'race-one',
  }, { serviceRequestCoordinator: coordinator });
  assert.equal(conflict.status, 409);
  assert.deepEqual(await conflict.json(), { error: 'IDEMPOTENCY_CONFLICT' });
});

test('service-request route rejects smuggled paths and preserves state on synthetic failure', async () => {
  const env = envFor();
  const coordinator = createServiceRequestCoordinator();
  const created = await create(env, coordinator);
  const id = created.request.id;
  const malformed = await call(env, `/api/service-requests/${id}/extra`, 'PATCH', {}, { serviceRequestCoordinator: coordinator });
  assert.equal(malformed.status, 404);
  const missingExpected = await call(env, `/api/service-requests/${id}`, 'PATCH', { tenantId: 't-1', status: 'submitted' }, { serviceRequestCoordinator: coordinator });
  assert.equal(missingExpected.status, 400);
  let fail = true;
  const failed = await call(env, `/api/service-requests/${id}`, 'PATCH', {
    tenantId: 't-1', status: 'submitted', expectedRevision: created.revision, idempotencyKey: 'failure-retry',
  }, { serviceRequestCoordinator: coordinator, serviceRequestFailureInjector: async () => fail });
  assert.equal(failed.status, 500);
  const row = env.DB.db.prepare('SELECT status, updated_at FROM service_requests WHERE id = ?').get(id);
  assert.equal(row.status, 'draft');
  assert.equal(row.updated_at, created.revision);
  fail = false;
  const retried = await call(env, `/api/service-requests/${id}`, 'PATCH', {
    tenantId: 't-1', status: 'submitted', expectedRevision: created.revision, idempotencyKey: 'failure-retry',
  }, { serviceRequestCoordinator: coordinator, serviceRequestFailureInjector: async () => fail });
  assert.equal(retried.status, 200);
});

test('document link contract is local metadata-only and tenant-bound', () => {
  const document = {
    documentId: 'doc_123e4567-e89b-42d3-a456-426614174000', tenantId: 't-1', ownerUserId: 'u-member', status: 'pending',
    contentType: 'application/pdf', sizeBytes: 12, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
  };
  const intent = { intentId: 'intent-1', documentId: document.documentId, tenantId: 't-1', actorId: 'u-member', expiresAt: '2026-01-01T00:10:00.000Z' };
  const linked = linkDocumentToServiceRequest({ principal: member, serviceRequest: { id: 'req_local', tenantId: 't-1', requesterId: 'u-member', status: 'draft' }, document, uploadIntent: intent, now: Date.parse('2026-01-01T00:05:00.000Z') });
  assert.deepEqual(linked, { serviceRequestId: 'req_local', tenantId: 't-1', documentId: document.documentId, intentId: 'intent-1', documentStatus: 'pending', intentExpiresAt: intent.expiresAt });
  assert.equal('bytes' in linked, false);
  assert.equal('storageKey' in linked, false);
  assert.equal('idempotencyKey' in linked, false);
  assert.throws(() => linkDocumentToServiceRequest({ principal: member, serviceRequest: { id: 'req_local', tenantId: 't-2', requesterId: 'u-member', status: 'draft' }, document, uploadIntent: intent, now: Date.parse('2026-01-01T00:05:00.000Z') }), /NOT_FOUND/);
});

test('document metadata and upload-intent routes are strict, injected, and bytes-free', async () => {
  const env = envFor();
  const documentId = 'doc_123e4567-e89b-42d3-a456-426614174000';
  const metadata = {
    documentId, tenantId: 't-1', ownerUserId: 'u-member', status: 'pending', contentType: 'application/pdf', sizeBytes: 12,
    createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
  };
  const documentRoutes = {
    loadDocumentMetadata: async () => metadata,
    loadExistingIntent: async () => null,
    createIntentId: async () => 'intent-local-1',
    createNonce: async () => 'nonce-local-1',
    now: () => Date.parse('2026-01-01T00:01:00.000Z'),
  };
  const read = await call(env, `/api/documents/${documentId}/metadata?tenantId=t-1`, 'GET', undefined, { documentRoutes });
  assert.equal(read.status, 200);
  const readBody = await read.json();
  assert.equal(readBody.document.documentId, documentId);
  assert.equal('ownerUserId' in readBody.document, false);
  const upload = await call(env, `/api/documents/${documentId}/upload-intents`, 'POST', {
    tenantId: 't-1', filename: 'proof.pdf', contentType: 'application/pdf', sizeBytes: 12, idempotencyKey: 'local-intent-1',
  }, { documentRoutes });
  assert.equal(upload.status, 201);
  const uploadBody = await upload.json();
  assert.equal(uploadBody.uploadIntent.documentId, documentId);
  assert.equal('bytes' in uploadBody.uploadIntent, false);
  assert.equal('url' in uploadBody.uploadIntent, false);
  assert.equal('storageKey' in uploadBody.uploadIntent, false);
  assert.equal((await call(env, `/api/documents/${documentId}/metadata/extra?tenantId=t-1`, 'GET', undefined, { documentRoutes })).status, 404);
  assert.equal((await call(env, `/api/documents/${documentId}/metadata/?tenantId=t-1`, 'GET', undefined, { documentRoutes })).status, 404);
  assert.equal((await call(env, `/api/documents/${documentId}/upload`, 'POST', {}, { documentRoutes })).status, 404);
  assert.equal((await call(env, `/api/documents/${documentId}/upload-intents/`, 'POST', {}, { documentRoutes })).status, 404);
});
