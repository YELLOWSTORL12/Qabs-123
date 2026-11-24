import test from 'node:test';
import assert from 'node:assert/strict';
import initSqlJs from 'sql.js';
import { createRequire } from 'node:module';
import { AUTH_SCHEMA, signUp, logIn } from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/auth.mjs';
import { ensureSchema } from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/platform.mjs';
import { commerceRoute } from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/commerce.mjs';

const require = createRequire(import.meta.url);
const SQL = await initSqlJs({ locateFile: file => require.resolve('sql.js/dist/' + file) });

function createLocalD1(sqlite) {
  const statement = (sql, params = []) => ({
    bind(...values) { return statement(sql, values); },
    async first() {
      const stmt = sqlite.prepare(sql);
      try { stmt.bind(params); return stmt.step() ? stmt.getAsObject() : null; }
      finally { stmt.free(); }
    },
    async all() {
      const stmt = sqlite.prepare(sql);
      const results = [];
      try { stmt.bind(params); while (stmt.step()) results.push(stmt.getAsObject()); }
      finally { stmt.free(); }
      return { results, success: true, meta: { changes: sqlite.getRowsModified() } };
    },
    async run() {
      sqlite.run(sql, params);
      return { success: true, meta: { changes: sqlite.getRowsModified() } };
    }
  });
  return {
    prepare(sql) { return statement(sql); },
    async batch(statements) {
      const results = [];
      sqlite.run('BEGIN');
      try {
        for (const item of statements) results.push(await item.all());
        sqlite.run('COMMIT');
        return results;
      } catch (error) {
        sqlite.run('ROLLBACK');
        throw error;
      }
    }
  };
}

function makeRequest(method, path, cookie, payload) {
  return new Request('https://qabs-ci.test' + path, {
    method,
    headers: {
      ...(cookie ? { cookie } : {}),
      ...(payload !== undefined ? { 'content-type': 'application/json' } : {})
    },
    ...(payload !== undefined ? { body: JSON.stringify(payload) } : {})
  });
}

async function api(env, method, path, cookie, payload) {
  const response = await commerceRoute(
    makeRequest(method, path, cookie, payload),
    env,
    new URL('https://qabs-ci.test' + path)
  );
  assert.ok(response instanceof Response, 'commerceRoute must return a Response');
  const body = await response.json();
  console.log('[HTTP]', method, path, response.status, JSON.stringify(body));
  return { status: response.status, body };
}

async function storeCount(DB) {
  const row = await DB.prepare('SELECT COUNT(*) AS count FROM staging_stores').first();
  return Number(row.count);
}

test('QABS store creation: nine authenticated D1 integration checks', async t => {
  const sqlite = new SQL.Database();
  sqlite.run('PRAGMA foreign_keys = ON');
  const DB = createLocalD1(sqlite);
  const env = { DB };

  for (const sql of AUTH_SCHEMA.split(';').map(part => part.trim()).filter(Boolean)) {
    await DB.prepare(sql).run();
  }
  await ensureSchema(DB);

  const passwordA = 'CI-Only-Account-A-2026!';
  const passwordB = 'CI-Only-Account-B-2026!';
  const emailA = 'ci-store-owner-a@example.test';
  const emailB = 'ci-store-owner-b@example.test';
  let cookieA;
  let cookieB;
  let storeId;
  let storeSlug = 'ci-store-owner-a-unique';
  let initialCount;

  try {
    await t.test('1. create first test account and log in', async () => {
      const signup = await signUp(DB, emailA, passwordA);
      assert.equal(signup.status, 200, JSON.stringify(signup.body));
      const login = await logIn(DB, emailA, passwordA);
      assert.equal(login.status, 200, JSON.stringify(login.body));
      assert.equal(login.body.user.email, emailA);
      cookieA = login.cookie.split(';')[0];
      assert.ok(cookieA.startsWith('qabs_staging_session='));
      console.log('[PASS 1] signup=200 login=200; session cookie issued (value redacted)');
    });

    await t.test('2. create a store through POST', async () => {
      const result = await api(env, 'POST', '/api/platform/stores', cookieA, {
        name: 'CI Account A Store',
        slug: storeSlug
      });
      assert.equal(result.status, 201, JSON.stringify(result.body));
      storeId = result.body.store?.id;
      assert.ok(storeId, 'created store id must be returned');
    });

    await t.test('3. verify new store status is draft', async () => {
      const result = await api(env, 'GET', '/api/platform/stores/' + storeId, cookieA);
      assert.equal(result.status, 200, JSON.stringify(result.body));
      assert.equal(result.body.store.status, 'draft');
    });

    await t.test('4. GET store list contains the new store', async () => {
      const result = await api(env, 'GET', '/api/platform/stores', cookieA);
      assert.equal(result.status, 200, JSON.stringify(result.body));
      assert.ok(result.body.stores.some(store => store.id === storeId));
    });

    await t.test('5. create second account and verify its store list is isolated', async () => {
      const signup = await signUp(DB, emailB, passwordB);
      assert.equal(signup.status, 200, JSON.stringify(signup.body));
      const login = await logIn(DB, emailB, passwordB);
      assert.equal(login.status, 200, JSON.stringify(login.body));
      cookieB = login.cookie.split(';')[0];
      const result = await api(env, 'GET', '/api/platform/stores', cookieB);
      assert.equal(result.status, 200, JSON.stringify(result.body));
      assert.deepEqual(result.body.stores, []);
    });

    await t.test('6. second account cannot access first account store', async () => {
      const result = await api(env, 'GET', '/api/platform/stores/' + storeId, cookieB);
      assert.equal(result.status, 404, JSON.stringify(result.body));
      assert.deepEqual(result.body, { error: 'NOT_FOUND' });
    });

    await t.test('7. duplicate slug is rejected with HTTP 409', async () => {
      const result = await api(env, 'POST', '/api/platform/stores', cookieA, {
        name: 'Another store with same slug',
        slug: storeSlug
      });
      assert.equal(result.status, 409, JSON.stringify(result.body));
      assert.deepEqual(result.body, { error: 'STORE_SLUG_EXISTS' });
    });

    await t.test('8. missing required fields are rejected with HTTP 400', async () => {
      const result = await api(env, 'POST', '/api/platform/stores', cookieA, { name: 'Missing slug store' });
      assert.equal(result.status, 400, JSON.stringify(result.body));
      assert.deepEqual(result.body, { error: 'INVALID_STORE' });
    });

    await t.test('9. rejected requests do not create a store record', async () => {
      initialCount = await storeCount(DB);
      const duplicate = await api(env, 'POST', '/api/platform/stores', cookieA, {
        name: 'Rejected duplicate',
        slug: storeSlug
      });
      const missing = await api(env, 'POST', '/api/platform/stores', cookieA, { name: 'Rejected missing slug' });
      const finalCount = await storeCount(DB);
      assert.equal(duplicate.status, 409);
      assert.equal(missing.status, 400);
      assert.equal(finalCount, initialCount, 'rejected POST requests must not persist store rows');
      console.log('[PASS 9] store rows unchanged after 409 and 400 rejections:', finalCount);
    });
  } finally {
    sqlite.close();
  }
});
