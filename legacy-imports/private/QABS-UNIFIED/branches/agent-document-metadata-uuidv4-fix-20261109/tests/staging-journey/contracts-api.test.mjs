import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { handleRequest, json } from '../../apps/staging-journey/worker.mjs';
import { bankingRoute } from '../../apps/staging-journey/banking.mjs';
import { serviceRequestRoute } from '../../services/service-requests/route.mjs';
import { readFileSync } from 'node:fs';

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

function envFor(principal) {
  const DB = new D1Memory();
  DB.db.prepare('INSERT INTO users (id,email,password_hash,password_salt) VALUES (?,?,?,?)').run('u-owner', 'owner@example.test', 'x', 'x');
  DB.db.prepare('INSERT INTO users (id,email,password_hash,password_salt) VALUES (?,?,?,?)').run('u-member', 'member@example.test', 'x', 'x');
  DB.db.prepare('INSERT INTO tenants (id,name,status) VALUES (?,?,?)').run('t-1', 'Synthetic tenant', 'approved');
  DB.db.prepare('INSERT INTO memberships (user_id,tenant_id,role) VALUES (?,?,?)').run('u-owner', 't-1', 'owner');
  return { DB, APP_ORIGIN: 'https://local.test', loadPrincipal: async () => principal };
}

test('banking API covers owner/manager/member create, update, and disable', async () => {
  const owner = { id: 'u-owner', memberships: [{ tenantId: 't-1', role: 'owner' }] };
  const manager = { id: 'u-manager', memberships: [{ tenantId: 't-1', role: 'manager' }] };
  const member = { id: 'u-member', memberships: [{ tenantId: 't-1', role: 'member' }] };
  const env = envFor(owner);
  const deps = { json, loadPrincipal: env.loadPrincipal };
  const post = await bankingRoute(new Request('https://local.test/api/banking/methods', { method: 'POST', headers: { Origin: env.APP_ORIGIN, 'content-type': 'application/json' }, body: JSON.stringify({ tenantId: 't-1', kind: 'provider', provider: 'Synthetic', label: 'Owner method', last4: '1234' }) }), env, deps);
  assert.equal(post.status, 201);
  const methodId = (await post.json()).method.id;
  env.loadPrincipal = async () => manager;
  const patch = await bankingRoute(new Request(`https://local.test/api/banking/methods/${methodId}`, { method: 'PATCH', headers: { Origin: env.APP_ORIGIN, 'content-type': 'application/json' }, body: JSON.stringify({ label: 'Manager label' }) }), env, { json, loadPrincipal: env.loadPrincipal });
  assert.equal(patch.status, 200);
  env.loadPrincipal = async () => member;
  const denied = await bankingRoute(new Request(`https://local.test/api/banking/methods/${methodId}`, { method: 'DELETE', headers: { Origin: env.APP_ORIGIN } }), env, { json, loadPrincipal: env.loadPrincipal });
  assert.equal(denied.status, 403);
  env.loadPrincipal = async () => manager;
  const disabled = await bankingRoute(new Request(`https://local.test/api/banking/methods/${methodId}`, { method: 'DELETE', headers: { Origin: env.APP_ORIGIN } }), env, { json, loadPrincipal: env.loadPrincipal });
  assert.equal(disabled.status, 200);
});

test('service request API covers member submission and operations review transition', async () => {
  const member = { id: 'u-member', memberships: [{ tenantId: 't-1', role: 'member' }] };
  const operations = { id: 'u-ops', globalRoles: ['operations'], memberships: [] };
  const env = envFor(member);
  env.loadPrincipal = async () => member;
  const created = await serviceRequestRoute(new Request('https://local.test/api/service-requests', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ tenantId: 't-1', serviceKey: 'formation', summary: 'Synthetic request' }) }), env, { json, loadPrincipal: env.loadPrincipal });
  assert.equal(created.status, 201);
  const record = (await created.json()).request;
  const submitted = await serviceRequestRoute(new Request(`https://local.test/api/service-requests/${record.id}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ status: 'submitted' }) }), env, { json, loadPrincipal: env.loadPrincipal });
  assert.equal(submitted.status, 200);
  env.loadPrincipal = async () => operations;
  const reviewed = await serviceRequestRoute(new Request(`https://local.test/api/service-requests/${record.id}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ status: 'in_review' }) }), env, { json, loadPrincipal: env.loadPrincipal });
  assert.equal(reviewed.status, 200);
  assert.equal((await reviewed.json()).request.status, 'in_review');
});


test('service request list is tenant-scoped, role-guarded, paginated, and status-filtered', async () => {
  const owner = { id: 'u-owner', memberships: [{ tenantId: 't-1', role: 'owner' }] };
  const manager = { id: 'u-manager', memberships: [{ tenantId: 't-1', role: 'manager' }] };
  const member = { id: 'u-member', memberships: [{ tenantId: 't-1', role: 'member' }] };
  const operations = { id: 'u-ops', globalRoles: ['operations'], memberships: [] };
  const env = envFor(owner);
  const rows = [
    ['req-a', 't-1', 'u-member', 'formation', 'A', 'submitted', '2026-11-09T18:00:00.000Z'],
    ['req-b', 't-1', 'u-member', 'compliance', 'B', 'approved', '2026-11-09T17:00:00.000Z'],
    ['req-c', 't-1', 'u-member', 'branding', 'C', 'submitted', '2026-11-09T16:00:00.000Z'],
    ['req-x', 't-2', 'u-member', 'formation', 'X', 'submitted', '2026-11-09T15:00:00.000Z'],
  ];
  env.DB.db.exec("INSERT INTO tenants (id,name,status) VALUES ('t-2','Other tenant','approved')");
  for (const row of rows) env.DB.db.prepare('INSERT INTO service_requests (id, tenant_id, requester_id, service_key, summary, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(...row, row[6]);
  const get = (principal, query = '') => serviceRequestRoute(new Request(`https://local.test/api/service-requests${query}`, { method: 'GET' }), { ...env, loadPrincipal: async () => principal }, { json, loadPrincipal: async () => principal });

  const ownerPage = await get(owner, '?tenantId=t-1&page=1&pageSize=2');
  assert.equal(ownerPage.status, 200);
  const ownerBody = await ownerPage.json();
  assert.equal(ownerBody.total, 3);
  assert.equal(ownerBody.totalPages, 2);
  assert.equal(ownerBody.requests.length, 2);
  assert.equal(ownerBody.requests.every((item) => item.tenantId === 't-1'), true);

  const managerStatus = await get(manager, '?tenantId=t-1&status=submitted&pageSize=100');
  assert.equal(managerStatus.status, 200);
  const managerBody = await managerStatus.json();
  assert.equal(managerBody.total, 2);
  assert.equal(managerBody.requests.every((item) => item.status === 'submitted'), true);

  const memberDenied = await get(member, '?tenantId=t-1');
  assert.equal(memberDenied.status, 403);
  const crossTenantDenied = await get(owner, '?tenantId=t-2');
  assert.equal(crossTenantDenied.status, 403);
  const unauthenticated = await get(null, '?tenantId=t-1');
  assert.equal(unauthenticated.status, 401);

  const operationsGlobal = await get(operations, '?page=1&pageSize=100');
  assert.equal(operationsGlobal.status, 200);
  const operationsBody = await operationsGlobal.json();
  assert.equal(operationsBody.total, 4);
  assert.equal(operationsBody.requests.some((item) => item.tenantId === 't-2'), true);
  assert.equal('summary' in operationsBody.requests[0], false);
  assert.equal('requesterId' in operationsBody.requests[0], false);

  const operationsScoped = await get(operations, '?tenantId=t-1&page=2&pageSize=2');
  assert.equal(operationsScoped.status, 200);
  const operationsScopedBody = await operationsScoped.json();
  assert.equal(operationsScopedBody.total, 3);
  assert.equal(operationsScopedBody.requests.length, 1);

  const empty = await get(owner, '?tenantId=t-1&status=closed');
  assert.equal(empty.status, 200);
  const emptyBody = await empty.json();
  assert.equal(emptyBody.total, 0);
  assert.deepEqual(emptyBody.requests, []);
  assert.equal(emptyBody.totalPages, 0);

  const badPageSize = await get(owner, '?tenantId=t-1&pageSize=101');
  assert.equal(badPageSize.status, 400);
  const badStatus = await get(operations, '?status=unknown');
  assert.equal(badStatus.status, 400);
  const missingTenant = await get(owner);
  assert.equal(missingTenant.status, 400);
});


test('service request list emits one bounded audit event per outcome without sensitive fields', async () => {
  const owner = { id: 'u-owner', memberships: [{ tenantId: 't-1', role: 'owner' }] };
  const member = { id: 'u-member', memberships: [{ tenantId: 't-1', role: 'member' }] };
  const operations = { id: 'u-ops', globalRoles: ['operations'], memberships: [] };
  const auditEvents = [];
  const env = envFor(owner);
  env.DB.db.prepare('INSERT INTO service_requests (id, tenant_id, requester_id, service_key, summary, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run('req-audit', 't-1', 'u-member', 'formation', 'synthetic secret-like document text', 'submitted', '2026-11-09T18:00:00.000Z', '2026-11-09T18:00:00.000Z');
  const get = (principal, query = '', requestId = 'audit-1') => serviceRequestRoute(
    new Request(`https://local.test/api/service-requests${query}`, { method: 'GET', headers: { 'x-request-id': requestId } }),
    { ...env, loadPrincipal: async () => principal },
    { json, loadPrincipal: async () => principal, audit: (event) => auditEvents.push(event) },
  );

  const success = await get(operations, '?tenantId=t-1');
  assert.equal(success.status, 200);
  const denied = await get(member, '?tenantId=t-1', 'audit-2');
  assert.equal(denied.status, 403);
  const crossTenant = await get(owner, '?tenantId=t-2', 'audit-3');
  assert.equal(crossTenant.status, 403);
  const unauthenticated = await get(null, '?tenantId=t-1', 'audit-4');
  assert.equal(unauthenticated.status, 401);
  const failed = await get(operations, '?status=not-a-status', 'audit-5');
  assert.equal(failed.status, 400);

  assert.equal(auditEvents.length, 5);
  assert.deepEqual(auditEvents.map((event) => event.result), ['success', 'forbidden', 'forbidden', 'unauthenticated', 'failure']);
  assert.deepEqual(auditEvents.map((event) => event.tenantId), ['t-1', 't-1', 't-2', 't-1', null]);
  assert.deepEqual(auditEvents.map((event) => event.actorId), ['u-ops', 'u-member', 'u-owner', 'anonymous', 'u-ops']);
  for (const event of auditEvents) {
    assert.deepEqual(Object.keys(event).sort(), ['action', 'actorId', 'occurredAt', 'requestId', 'result', 'tenantId']);
    assert.equal(event.action, 'service_request.list');
    assert.equal('summary' in event, false);
    assert.equal('secret' in event, false);
  }
});

test('audit event contract rejects unbounded or unsupported fields', async () => {
  const { createLocalAuditEvent } = await import('../../services/audit/index.mjs');
  assert.throws(() => createLocalAuditEvent({ actorId: 'u', action: 'service_request.list', tenantId: 't-1', requestId: 'x'.repeat(129), result: 'success' }), /INVALID_AUDIT_REQUEST/);
  assert.throws(() => createLocalAuditEvent({ actorId: 'u', action: 'service_request.list', tenantId: 't-1', requestId: 'x', result: 'success', occurredAt: '' }), /INVALID_AUDIT_TIME/);
});

test('worker route forwards the local audit sink without exposing request content', async () => {
  const operations = { id: 'u-ops', globalRoles: ['operations'], memberships: [] };
  const env = envFor(operations);
  env.DB.db.exec("INSERT INTO tenants (id,name,status) VALUES ('t-2','Other tenant','approved')");
  env.DB.db.prepare('INSERT INTO service_requests (id, tenant_id, requester_id, service_key, summary, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
    'req-worker-audit', 't-1', 'u-member', 'formation', 'synthetic document text', 'submitted', '2026-11-09T18:00:00.000Z', '2026-11-09T18:00:00.000Z',
  );
  const events = [];
  const response = await handleRequest(
    new Request('https://local.test/api/service-requests?tenantId=t-1', { headers: { 'x-request-id': 'worker-audit-1' } }),
    env,
    { loadPrincipal: async () => operations, audit: (event) => events.push(event) },
  );
  assert.equal(response.status, 200);
  assert.equal(events.length, 1);
  assert.deepEqual(Object.keys(events[0]).sort(), ['action', 'actorId', 'occurredAt', 'requestId', 'result', 'tenantId']);
  assert.deepEqual(events[0], {
    actorId: 'u-ops',
    action: 'service_request.list',
    tenantId: 't-1',
    requestId: 'worker-audit-1',
    result: 'success',
    occurredAt: events[0].occurredAt,
  });
  assert.equal(JSON.stringify(events[0]).includes('synthetic document text'), false);
});

test('worker audit sink failure is fail-closed without a duplicate retry', async () => {
  const operations = { id: 'u-ops', globalRoles: ['operations'], memberships: [] };
  const env = envFor(operations);
  let calls = 0;
  const response = await handleRequest(
    new Request('https://local.test/api/service-requests?tenantId=t-1', { headers: { 'x-request-id': 'worker-audit-failure' } }),
    env,
    {
      loadPrincipal: async () => operations,
      audit: async () => {
        calls += 1;
        throw new Error('synthetic audit sink failure');
      },
    },
  );
  assert.equal(response.status, 500);
  assert.equal(calls, 1);
  assert.equal((await response.text()).includes('synthetic audit sink failure'), false);
});

test('local document metadata contract scopes tenants, roles, ownership, and status without file storage', async () => {
  const { documentMetadataRoute } = await import('../../services/document-metadata/route.mjs');
  const { DOCUMENT_METADATA_STATUSES, isOpaqueDocumentId, normalizeDocumentMetadata } = await import('../../services/document-metadata-index.mjs');
  assert.deepEqual(DOCUMENT_METADATA_STATUSES, ['pending', 'approved', 'rejected']);
  assert.equal(isOpaqueDocumentId('doc_123e4567-e89b-42d3-a456-426614174000'), true);
  assert.equal(isOpaqueDocumentId('doc_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'), false);
  const docs = new Map([
    ['doc_123e4567-e89b-42d3-a456-426614174000', { documentId: 'doc_123e4567-e89b-42d3-a456-426614174000', tenantId: 't-1', ownerUserId: 'u-member', status: 'pending', contentType: 'application/pdf', sizeBytes: 12, createdAt: '2026-11-09T18:00:00.000Z', updatedAt: '2026-11-09T18:00:00.000Z', objectKey: 'secret/object-key', summary: 'private synthetic text' }],
    ['doc_123e4567-e89b-42d3-a456-426614174001', { documentId: 'doc_123e4567-e89b-42d3-a456-426614174001', tenantId: 't-2', ownerUserId: 'u-other', status: 'approved', contentType: 'image/png', sizeBytes: 24, createdAt: '2026-11-09T18:01:00.000Z', updatedAt: '2026-11-09T18:01:00.000Z' }],
  ]);
  const owner = { id: 'u-owner', memberships: [{ tenantId: 't-1', role: 'owner' }] };
  const manager = { id: 'u-manager', memberships: [{ tenantId: 't-1', role: 'manager' }] };
  const member = { id: 'u-member', memberships: [{ tenantId: 't-1', role: 'member' }] };
  const otherMember = { id: 'u-other', memberships: [{ tenantId: 't-2', role: 'member' }] };
  const operations = { id: 'u-ops', globalRoles: ['operations'], memberships: [] };
  const calls = [];
  const get = (principal, path, query = '') => documentMetadataRoute(
    new Request(`https://local.test${path}${query}`, { method: 'GET' }),
    {},
    {
      json,
      loadPrincipal: async () => principal,
      loadDocumentMetadata: async (documentId, tenantId) => {
        calls.push([documentId, tenantId]);
        const record = docs.get(documentId);
        return record && record.tenantId === tenantId ? record : null;
      },
    },
  );

  const ownerView = await get(owner, '/api/documents/doc_123e4567-e89b-42d3-a456-426614174000/metadata', '?tenantId=t-1');
  assert.equal(ownerView.status, 200);
  const ownerBody = await ownerView.json();
  assert.deepEqual(ownerBody.document, {
    documentId: 'doc_123e4567-e89b-42d3-a456-426614174000', tenantId: 't-1', status: 'pending', contentType: 'application/pdf', sizeBytes: 12,
    createdAt: '2026-11-09T18:00:00.000Z', updatedAt: '2026-11-09T18:00:00.000Z',
  });
  assert.equal('ownerUserId' in ownerBody.document, false);
  assert.equal('objectKey' in ownerBody.document, false);
  assert.equal('summary' in ownerBody.document, false);

  assert.equal((await get(manager, '/api/documents/doc_123e4567-e89b-42d3-a456-426614174000/metadata', '?tenantId=t-1')).status, 200);
  assert.equal((await get(member, '/api/documents/doc_123e4567-e89b-42d3-a456-426614174000/metadata', '?tenantId=t-1')).status, 200);
  assert.equal((await get(member, '/api/documents/doc_123e4567-e89b-42d3-a456-426614174001/metadata', '?tenantId=t-1')).status, 404);
  assert.equal((await get(otherMember, '/api/documents/doc_123e4567-e89b-42d3-a456-426614174001/metadata', '?tenantId=t-2')).status, 200);
  assert.equal((await get(owner, '/api/documents/doc_123e4567-e89b-42d3-a456-426614174001/metadata', '?tenantId=t-2')).status, 403);
  assert.equal((await get(operations, '/api/documents/doc_123e4567-e89b-42d3-a456-426614174001/metadata', '?tenantId=t-2')).status, 200);
  assert.equal((await get(operations, '/api/documents/doc_123e4567-e89b-42d3-a456-426614174001/metadata')).status, 403);
  assert.equal((await get(null, '/api/documents/doc_123e4567-e89b-42d3-a456-426614174000/metadata', '?tenantId=t-1')).status, 401);
  assert.equal((await get(owner, '/api/documents/doc_zz/metadata', '?tenantId=t-1')).status, 404);
  assert.equal((await get(owner, '/api/documents/doc_123e4567-e89b-42d3-a456-426614174099/metadata', '?tenantId=t-1')).status, 404);
  assert.equal(calls.some(([documentId, tenantId]) => documentId === 'doc_123e4567-e89b-42d3-a456-426614174001' && tenantId === 't-1'), true);
  assert.throws(() => normalizeDocumentMetadata({ documentId: 'doc_short', tenantId: 't-1', ownerUserId: 'u', status: 'pending', contentType: 'application/pdf', sizeBytes: 1, createdAt: 'x', updatedAt: 'x' }), /INVALID_DOCUMENT_ID/);
  assert.throws(() => normalizeDocumentMetadata({ documentId: 'doc_123e4567-e89b-42d3-a456-426614174099', tenantId: 't-1', ownerUserId: 'u', status: 'in_review', contentType: 'application/pdf', sizeBytes: 1, createdAt: 'x', updatedAt: 'x' }), /INVALID_DOCUMENT_STATUS/);
});

test('local document metadata API requires injected loaders and rejects writes', async () => {
  const { documentMetadataRoute } = await import('../../services/document-metadata/route.mjs');
  const path = '/api/documents/doc_123e4567-e89b-42d3-a456-426614174000/metadata';
  const principal = { id: 'u-owner', memberships: [{ tenantId: 't-1', role: 'owner' }] };
  const missing = await documentMetadataRoute(new Request(`https://local.test${path}?tenantId=t-1`), {}, { json, loadPrincipal: async () => principal });
  assert.equal(missing.status, 503);
  const write = await documentMetadataRoute(new Request(`https://local.test${path}?tenantId=t-1`, { method: 'POST' }), {}, { json, loadPrincipal: async () => principal, loadDocumentMetadata: async () => null });
  assert.equal(write.status, 405);
});
