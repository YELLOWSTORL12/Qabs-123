import test from 'node:test';
import assert from 'node:assert/strict';
import worker, { sessionCookie } from '../infrastructure/cloudflare/worker-template/src/index.mjs';

function ownerScopedDb({ ownerId = 'customer-a', existingOwnerId = 'customer-b' } = {}) {
  const state = { statements: [], writes: [], auditEvents: [] };
  const session = {
    session_id: 'synthetic-session-a',
    csrf_token: 'csrf-token-a',
    expires_at: new Date(Date.now() + 60_000).toISOString(),
    id: ownerId,
    email: 'customer-a@example.test',
    display_name: 'Customer A',
    business_name: null,
    business_type: 'individual',
    status: 'active',
    role: 'customer'
  };
  const DB = {
    prepare(sql) {
      let values = [];
      return {
        bind(...args) { values = args; return this; },
        async first() {
          if (sql.includes('SELECT s.id AS session_id')) return session;
          if (sql.includes('UPDATE stores SET name=?')) {
            state.statements.push({ sql, values });
            const [name, , storeId, scopedOwnerId] = values;
            if (storeId !== 'store-owned-by-b' || scopedOwnerId !== existingOwnerId || scopedOwnerId !== ownerId) return null;
            const row = { id: storeId, name, slug: 'store-b-123', status: 'draft' };
            state.writes.push(row);
            return row;
          }
          return null;
        },
        async all() {
          state.statements.push({ sql, values });
          assert.match(sql, /WHERE owner_user_id=\?/);
          assert.equal(values[0], ownerId);
          // Simulate D1 applying the owner predicate: customer A cannot see customer B's store.
          return { results: ownerId === existingOwnerId ? [{ id: 'store-owned-by-b', owner_user_id: ownerId }] : [] };
        },
        async run() {
          if (sql.includes('INSERT INTO audit_events')) state.auditEvents.push({ sql, values });
          return { success: true };
        }
      };
    }
  };
  return { DB, state };
}

function authenticatedRequest(path, { method = 'GET', body, csrf = true } = {}) {
  const env = { APP_ORIGIN: 'https://preview.example.test', SESSION_COOKIE_NAME: 'qabs_preview_session' };
  const token = 't'.repeat(43);
  const headers = {
    Origin: 'https://preview.example.test',
    Cookie: sessionCookie(token, env).split(';')[0]
  };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (csrf) headers['X-CSRF-Token'] = 'csrf-token-a';
  return {
    env,
    request: new Request(`https://preview.example.test/studio/api${path}`, {
      method,
      headers,
      ...(body !== undefined ? { body: JSON.stringify(body) } : {})
    })
  };
}

test('store list query is scoped to the authenticated customer and excludes another tenant', async () => {
  const { DB, state } = ownerScopedDb({ ownerId: 'customer-a', existingOwnerId: 'customer-b' });
  const { request, env } = authenticatedRequest('/store-drafts');
  const response = await worker.fetch(request, { ...env, DB });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { stores: [] });
  assert.equal(state.statements.length, 1);
  assert.match(state.statements[0].sql, /WHERE owner_user_id=\?/);
  assert.deepEqual(state.statements[0].values, ['customer-a']);
});

test('store update cannot edit a draft owned by a different customer', async () => {
  const { DB, state } = ownerScopedDb({ ownerId: 'customer-a', existingOwnerId: 'customer-b' });
  const { request, env } = authenticatedRequest('/store-drafts/store-owned-by-b', {
    method: 'PATCH',
    body: { name: 'Unauthorized rename' }
  });
  const response = await worker.fetch(request, { ...env, DB });
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), { error: 'store_not_found_or_not_editable' });
  assert.equal(state.writes.length, 0);
  assert.equal(state.auditEvents.length, 0);
  const update = state.statements.find(entry => entry.sql.includes('UPDATE stores SET name=?'));
  assert.ok(update);
  assert.match(update.sql, /id=\? AND owner_user_id=\?/);
  assert.equal(update.values[2], 'store-owned-by-b');
  assert.equal(update.values[3], 'customer-a');
});

test('store update rejects missing CSRF before querying or writing tenant data', async () => {
  const { DB, state } = ownerScopedDb();
  const { request, env } = authenticatedRequest('/store-drafts/store-owned-by-b', {
    method: 'PATCH',
    body: { name: 'Attempted rename' },
    csrf: false
  });
  const response = await worker.fetch(request, { ...env, DB });
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { error: 'csrf_rejected' });
  assert.equal(state.statements.length, 0);
  assert.equal(state.writes.length, 0);
  assert.equal(state.auditEvents.length, 0);
});


test('store submission cannot transition a draft owned by a different customer', async () => {
  const state = { update: null, auditEvents: [] };
  const session = {
    session_id: 'synthetic-session-a',
    csrf_token: 'csrf-token-a',
    expires_at: new Date(Date.now() + 60_000).toISOString(),
    id: 'customer-a',
    email: 'customer-a@example.test',
    display_name: 'Customer A',
    business_name: null,
    business_type: 'individual',
    status: 'active',
    role: 'customer'
  };
  const DB = {
    prepare(sql) {
      let values = [];
      return {
        bind(...args) { values = args; return this; },
        async first() {
          if (sql.includes('SELECT s.id AS session_id')) return session;
          if (sql.includes("UPDATE stores SET status='submitted'")) {
            state.update = { sql, values };
            // Simulate D1 owner predicate: the target belongs to customer B.
            return null;
          }
          return null;
        },
        async run() {
          if (sql.includes('INSERT INTO audit_events')) state.auditEvents.push({ sql, values });
          return { success: true };
        },
        async all() { return { results: [] }; }
      };
    }
  };
  const { request, env } = authenticatedRequest('/store-drafts/store-owned-by-b/submit', {
    method: 'POST'
  });
  const response = await worker.fetch(request, { ...env, DB });
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), { error: 'store_not_found_or_not_submittable' });
  assert.ok(state.update);
  assert.ok(state.update.sql.includes('id=? AND owner_user_id=?'));
  assert.equal(state.update.values[1], 'store-owned-by-b');
  assert.equal(state.update.values[2], 'customer-a');
  assert.equal(state.auditEvents.length, 0);
});


test('store submission rejects missing CSRF before attempting the tenant-scoped update', async () => {
  const state = { prepared: [], auditEvents: [] };
  const session = {
    session_id: 'synthetic-session-a',
    csrf_token: 'csrf-token-a',
    expires_at: new Date(Date.now() + 60_000).toISOString(),
    id: 'customer-a',
    email: 'customer-a@example.test',
    display_name: 'Customer A',
    business_name: null,
    business_type: 'individual',
    status: 'active',
    role: 'customer'
  };
  const DB = {
    prepare(sql) {
      state.prepared.push(sql);
      return {
        bind() { return this; },
        async first() {
          if (sql.includes('SELECT s.id AS session_id')) return session;
          return null;
        },
        async run() {
          if (sql.includes('INSERT INTO audit_events')) state.auditEvents.push(sql);
          return { success: true };
        },
        async all() { return { results: [] }; }
      };
    }
  };
  const { request, env } = authenticatedRequest('/store-drafts/store-owned-by-a/submit', {
    method: 'POST',
    csrf: false
  });
  const response = await worker.fetch(request, { ...env, DB });
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { error: 'csrf_rejected' });
  assert.equal(state.prepared.length, 1, 'only the session lookup may occur before CSRF rejection');
  assert.equal(state.prepared.some(sql => sql.includes("UPDATE stores SET status='submitted'")), false);
  assert.equal(state.auditEvents.length, 0);
});
