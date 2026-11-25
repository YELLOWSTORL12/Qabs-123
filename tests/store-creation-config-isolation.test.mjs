import test from 'node:test';
import assert from 'node:assert/strict';
import initSqlJs from 'sql.js';
import { createRequire } from 'node:module';
import { AUTH_SCHEMA, signUp } from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/auth.mjs';
import { ensureSchema } from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/platform.mjs';
import { commerceRoute } from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/commerce.mjs';

const require = createRequire(import.meta.url);
const SQL = await initSqlJs({ locateFile: file => require.resolve('sql.js/dist/' + file) });

function createD1(db) {
  const statement = (sql, params = []) => ({
    bind(...values) { return statement(sql, values); },
    async first() {
      const stmt = db.prepare(sql);
      try { stmt.bind(params); return stmt.step() ? stmt.getAsObject() : null; }
      finally { stmt.free(); }
    },
    async all() {
      const stmt = db.prepare(sql);
      const results = [];
      try { stmt.bind(params); while (stmt.step()) results.push(stmt.getAsObject()); }
      finally { stmt.free(); }
      return { results, success: true, meta: { changes: db.getRowsModified() } };
    },
    async run() {
      db.run(sql, params);
      return { success: true, meta: { changes: db.getRowsModified() } };
    }
  });
  return {
    prepare(sql) { return statement(sql); },
    async batch(statements) {
      const results = [];
      db.run('BEGIN');
      try {
        for (const item of statements) results.push(await item.all());
        db.run('COMMIT');
        return results;
      } catch (error) {
        db.run('ROLLBACK');
        throw error;
      }
    }
  };
}

function request(method, path, cookie, payload) {
  return new Request('https://qabs.test' + path, {
    method,
    headers: { cookie, origin: 'https://qabs.test', ...(payload ? { 'content-type': 'application/json' } : {}) },
    ...(payload ? { body: JSON.stringify(payload) } : {})
  });
}

async function call(env, method, path, cookie, payload) {
  const response = await commerceRoute(request(method, path, cookie, payload), env, new URL('https://qabs.test' + path));
  assert.ok(response instanceof Response, 'commerceRoute must return a Response');
  return { status: response.status, body: await response.json() };
}

test('D1/SQLite integration: authenticated tenants cannot read or mutate another tenant store config', async () => {
  const sqlite = new SQL.Database();
  sqlite.run('PRAGMA foreign_keys = ON');
  const DB = createD1(sqlite);
  const env = { DB };

  for (const sql of AUTH_SCHEMA.split(';').map(part => part.trim()).filter(Boolean)) await DB.prepare(sql).run();
  await ensureSchema(DB);

  const accountA = await signUp(DB, 'tenant-a@example.test', 'Tenant-A-Password-2026!');
  const accountB = await signUp(DB, 'tenant-b@example.test', 'Tenant-B-Password-2026!');
  assert.equal(accountA.status, 200);
  assert.equal(accountB.status, 200);
  const cookieA = accountA.cookie.split(';')[0];
  const cookieB = accountB.cookie.split(';')[0];
  assert.notEqual(cookieA, cookieB, 'each tenant must use an independent authenticated session');

  const created = await call(env, 'POST', '/api/platform/stores', cookieA, {
    name: 'Tenant A Test Store',
    slug: 'tenant-a-test-store'
  });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  assert.equal(created.body.store.status, 'draft');
  const storeId = created.body.store.id;
  assert.ok(storeId);

  const initialRead = await call(env, 'GET', `/api/platform/stores/${storeId}/config`, cookieA);
  assert.equal(initialRead.status, 200, JSON.stringify(initialRead.body));
  assert.equal(initialRead.body.config.platform, null);

  const updated = await call(env, 'PATCH', `/api/platform/stores/${storeId}/config`, cookieA, {
    platform: 'qabs', template_id: 'template-a', currency: 'USD',
    description: 'Tenant A original description'
  });
  assert.equal(updated.status, 200, JSON.stringify(updated.body));
  assert.equal(updated.body.config.description, 'Tenant A original description');

  const readAfterUpdate = await call(env, 'GET', `/api/platform/stores/${storeId}/config`, cookieA);
  assert.equal(readAfterUpdate.status, 200, JSON.stringify(readAfterUpdate.body));
  assert.equal(readAfterUpdate.body.config.description, 'Tenant A original description');

  const tenantBGet = await call(env, 'GET', `/api/platform/stores/${storeId}/config`, cookieB);
  assert.equal(tenantBGet.status, 404);
  assert.deepEqual(tenantBGet.body, { error: 'NOT_FOUND' });

  const tenantBPatch = await call(env, 'PATCH', `/api/platform/stores/${storeId}/config`, cookieB, {
    description: 'Tenant B attempted overwrite'
  });
  assert.equal(tenantBPatch.status, 404);
  assert.deepEqual(tenantBPatch.body, { error: 'NOT_FOUND' });

  const finalRead = await call(env, 'GET', `/api/platform/stores/${storeId}/config`, cookieA);
  assert.equal(finalRead.status, 200, JSON.stringify(finalRead.body));
  assert.equal(finalRead.body.config.platform, 'qabs');
  assert.equal(finalRead.body.config.template_id, 'template-a');
  assert.equal(finalRead.body.config.currency, 'USD');
  assert.equal(finalRead.body.config.description, 'Tenant A original description');

  sqlite.close();
});
