import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { handleRequest } from '../../apps/staging-journey/worker.mjs';

class D1Stmt {
  constructor(db, sql) { this.db = db; this.sql = sql; this.args = []; }
  bind(...args) { this.args = args; return this; }
  first() { return this.db.prepare(this.sql).get(...this.args) ?? null; }
  all() { return { results: this.db.prepare(this.sql).all(...this.args) }; }
  run() { return this.db.prepare(this.sql).run(...this.args); }
}

class D1Memory {
  constructor() {
    this.db = new DatabaseSync(':memory:');
    this.db.exec(readFileSync(new URL('../../apps/staging-journey/schema.sql', import.meta.url), 'utf8'));
  }
  prepare(sql) { return new D1Stmt(this.db, sql); }
}

const ORIGIN = 'https://local.test';

function envFor() {
  const DB = new D1Memory();
  DB.db.prepare('INSERT INTO users (id,email,password_hash,password_salt) VALUES (?,?,?,?)').run('u-member', 'member@example.test', 'x', 'x');
  DB.db.prepare('INSERT INTO users (id,email,password_hash,password_salt) VALUES (?,?,?,?)').run('u-owner', 'owner@example.test', 'x', 'x');
  DB.db.prepare('INSERT INTO users (id,email,password_hash,password_salt) VALUES (?,?,?,?)').run('u-other', 'other@example.test', 'x', 'x');
  DB.db.prepare('INSERT INTO tenants (id,name,status) VALUES (?,?,?)').run('t-1', 'Synthetic tenant', 'approved');
  DB.db.prepare('INSERT INTO tenants (id,name,status) VALUES (?,?,?)').run('t-2', 'Other tenant', 'approved');
  return { DB, APP_ORIGIN: ORIGIN };
}

function principal(id, memberships = [], globalRoles = []) {
  return { id, memberships, globalRoles };
}

function makeRequest(path, method, body, { origin = ORIGIN, requestId = 'synthetic-service-request' } = {}) {
  const headers = { 'x-request-id': requestId };
  if (origin !== null) headers.Origin = origin;
  if (body !== undefined) headers['content-type'] = 'application/json';
  return new Request(`https://local.test${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function call(env, actor, path, method, body, options = {}, auditEvents = []) {
  return handleRequest(
    makeRequest(path, method, body, options),
    env,
    { loadPrincipal: async () => actor, audit: (event) => auditEvents.push(event) },
  );
}

test('customer portal worker completes the synthetic service-request lifecycle', async () => {
  const env = envFor();
  const member = principal('u-member', [{ tenantId: 't-1', role: 'member' }]);
  const owner = principal('u-owner', [{ tenantId: 't-1', role: 'owner' }]);
  const operations = principal('u-ops', [], ['operations']);

  const created = await call(env, member, '/api/service-requests', 'POST', {
    tenantId: 't-1',
    serviceKey: 'formation',
    summary: 'Synthetic customer request',
  });
  assert.equal(created.status, 201);
  const createdBody = await created.json();
  assert.equal(createdBody.request.tenantId, 't-1');
  assert.equal(createdBody.request.status, 'draft');
  const requestId = createdBody.request.id;
  assert.match(requestId, /^req_[0-9a-f-]{36}$/);

  const transition = async (actor, status) => {
    const response = await call(env, actor, `/api/service-requests/${requestId}`, 'PATCH', { status });
    assert.equal(response.status, 200, status);
    const body = await response.json();
    assert.equal(body.request.status, status);
    return body.request;
  };

  await transition(member, 'submitted');
  await transition(operations, 'in_review');
  await transition(operations, 'needs_info');
  await transition(member, 'submitted');
  await transition(operations, 'in_review');
  await transition(operations, 'approved');
  await transition(operations, 'in_progress');
  await transition(operations, 'completed');
  const closed = await transition(operations, 'closed');
  assert.equal(closed.status, 'closed');

  const listed = await call(env, owner, '/api/service-requests?tenantId=t-1&status=closed', 'GET');
  assert.equal(listed.status, 200);
  const listedBody = await listed.json();
  assert.equal(listedBody.total, 1);
  assert.equal(listedBody.requests[0].id, requestId);
  assert.equal(listedBody.requests[0].summary, 'Synthetic customer request');
});

test('customer portal lifecycle rejects CSRF, cross-tenant, non-requester, and invalid transitions', async () => {
  const env = envFor();
  const member = principal('u-member', [{ tenantId: 't-1', role: 'member' }]);
  const otherMember = principal('u-other', [{ tenantId: 't-2', role: 'member' }]);
  const sameTenantOther = principal('u-other', [{ tenantId: 't-1', role: 'member' }]);

  const created = await call(env, member, '/api/service-requests', 'POST', {
    tenantId: 't-1',
    serviceKey: 'formation',
    summary: 'Synthetic guarded request',
  });
  assert.equal(created.status, 201);
  const requestId = (await created.json()).request.id;

  const csrfBlocked = await call(env, member, `/api/service-requests/${requestId}`, 'PATCH', { status: 'submitted' }, { origin: null });
  assert.equal(csrfBlocked.status, 403);
  assert.deepEqual(await csrfBlocked.json(), { error: 'CSRF_BLOCKED' });

  const crossTenant = await call(env, otherMember, `/api/service-requests/${requestId}`, 'PATCH', { status: 'submitted' });
  assert.equal(crossTenant.status, 403);
  assert.deepEqual(await crossTenant.json(), { error: 'FORBIDDEN' });

  const nonRequester = await call(env, sameTenantOther, `/api/service-requests/${requestId}`, 'PATCH', { status: 'submitted' });
  assert.equal(nonRequester.status, 403);
  assert.deepEqual(await nonRequester.json(), { error: 'FORBIDDEN' });

  const invalid = await call(env, member, `/api/service-requests/${requestId}`, 'PATCH', { status: 'approved' });
  assert.equal(invalid.status, 409);
  assert.deepEqual(await invalid.json(), { error: 'INVALID_TRANSITION' });

  const valid = await call(env, member, `/api/service-requests/${requestId}`, 'PATCH', { status: 'submitted' });
  assert.equal(valid.status, 200);
  assert.equal((await valid.json()).request.status, 'submitted');
});

test('operations listing stays metadata-only while customer listing stays tenant-scoped', async () => {
  const env = envFor();
  const member = principal('u-member', [{ tenantId: 't-1', role: 'member' }]);
  const operations = principal('u-ops', [], ['operations']);
  const auditEvents = [];
  const created = await call(env, member, '/api/service-requests', 'POST', {
    tenantId: 't-1',
    serviceKey: 'compliance',
    summary: 'Synthetic sensitive-like summary',
  }, {}, auditEvents);
  const requestId = (await created.json()).request.id;

  const operationsList = await call(env, operations, '/api/service-requests', 'GET', undefined, {
    requestId: 'operations-list',
  }, auditEvents);
  assert.equal(operationsList.status, 200);
  const operationsBody = await operationsList.json();
  assert.equal(operationsBody.total, 1);
  assert.equal(operationsBody.requests[0].id, requestId);
  assert.equal('summary' in operationsBody.requests[0], false);
  assert.equal('requesterId' in operationsBody.requests[0], false);
  assert.equal(JSON.stringify(operationsBody).includes('Synthetic sensitive-like summary'), false);

  const memberList = await call(env, member, '/api/service-requests?tenantId=t-1', 'GET', undefined, {
    requestId: 'member-list',
  }, auditEvents);
  assert.equal(memberList.status, 403);
  assert.equal(auditEvents.filter((event) => event.action === 'service_request.list').length, 2);
});
