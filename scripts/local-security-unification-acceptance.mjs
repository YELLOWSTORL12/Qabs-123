// Local-only synthetic acceptance. Node 22.13+; never contacts Cloudflare or email/payment providers.
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import { randomUUID, pbkdf2Sync } from 'node:crypto';
import worker from '../infrastructure/cloudflare/worker-template/src/index.mjs';

function localD1(sqlite) {
  return {
    prepare(sql) {
      const stmt = sqlite.prepare(sql);
      let values = [];
      return {
        bind(...args) { values = args; return this; },
        async first() { return stmt.get(...values) ?? null; },
        async all() { return { success: true, results: stmt.all(...values) }; },
        async run() { const result = stmt.run(...values); return { success: true, meta: { changes: Number(result.changes), last_row_id: Number(result.lastInsertRowid) } }; }
      };
    },
    async batch(statements) {
      sqlite.exec('BEGIN');
      try {
        const results = [];
        for (const stmt of statements) results.push(await stmt.run());
        sqlite.exec('COMMIT');
        return results;
      } catch (error) { sqlite.exec('ROLLBACK'); throw error; }
    }
  };
}
const origin = 'https://local-qabs.example.invalid';
async function run(legacy = false) {
  const sqlite = new DatabaseSync(':memory:');
  try {
    const dir = new URL('../migrations/', import.meta.url);
    for (const file of readdirSync(dir).filter(f => f.endsWith('.sql')).sort()) sqlite.exec(readFileSync(new URL(file, dir), 'utf8'));
    if (legacy) {
      sqlite.exec("ALTER TABLE users ADD COLUMN salt TEXT NOT NULL DEFAULT ''; ALTER TABLE users ADD COLUMN iterations INTEGER NOT NULL DEFAULT 100000;");
      const salt = '1234567890abcdef1234567890abcdef';
      const hash = pbkdf2Sync('synthetic-legacy-password', Buffer.from(salt, 'hex'), 100000, 32, 'sha256').toString('hex');
      sqlite.prepare('INSERT INTO users(id,email,password_hash,salt,iterations,display_name) VALUES(?,?,?,?,?,?)').run('legacy-local', 'legacy@example.invalid', hash, salt, 100000, 'Synthetic Legacy');
      sqlite.prepare("INSERT INTO user_roles(user_id,role_id) VALUES(?,'role_customer')").run('legacy-local');
    }
    const env = { DB: localD1(sqlite), APP_ENV: 'preview', PREVIEW_EMAIL_VERIFICATION_BYPASS: 'true', APP_ORIGIN: origin };
    async function call(path, { method = 'GET', body, session, csrf = true, rev, expected = 200 } = {}) {
      const headers = new Headers({ Origin: origin, 'CF-Connecting-IP': '192.0.2.1' });
      if (session) { headers.set('Cookie', session.cookie); if (csrf) headers.set('X-CSRF-Token', session.csrf); }
      if (rev !== undefined) headers.set('If-Match', String(rev));
      if (body !== undefined) headers.set('Content-Type', 'application/json');
      const response = await worker.fetch(new Request(origin + '/studio/api' + path, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }), env);
      const json = await response.json();
      assert.equal(response.status, expected, path + ' expected ' + expected + ' got ' + response.status + ': ' + (json.error || ''));
      return { response, json };
    }
    async function register(label) {
      const email = label + '-' + randomUUID() + '@example.invalid', password = 'synthetic-password-2026!';
      const { response } = await call('/auth/register', { method: 'POST', body: { email, password, displayName: 'Synthetic ' + label, role: 'admin' }, expected: 201 });
      const cookieHeader = response.headers.get('set-cookie');
      assert.match(cookieHeader, /Secure/); assert.match(cookieHeader, /HttpOnly/);
      const cookie = cookieHeader.split(';')[0];
      const { json } = await call('/me', { session: { cookie, csrf: '' } });
      assert.equal(json.role, 'customer');
      return { cookie, csrf: json.csrfToken, id: json.id, email, password };
    }
    if (legacy) await call('/auth/login', { method: 'POST', body: { email: 'legacy@example.invalid', password: 'synthetic-legacy-password' } });
    const a = await register('A'), b = await register('B');
    const created = await call('/store-drafts', { method: 'POST', body: { name: 'Synthetic local store' }, session: a, expected: 201 });
    const store = created.json.store.id;
    const products = '/stores/' + store + '/products';
    const createdProduct = await call(products, { method: 'POST', body: { title: 'Synthetic local product', price_cents: 1250, stock: 7 }, session: a, expected: 201 });
    const product = createdProduct.json.product.id;
    assert.equal((await call(products, { session: a })).json.products.length, 1);
    assert.equal((await call('/store-drafts', { session: b })).json.stores.length, 0);
    await call(products, { session: b, expected: 404 });
    await call(products + '/' + product, { session: b, method: 'PATCH', rev: 1, body: { stock: 9 }, expected: 404 });
    await call(products, { session: a, csrf: false, method: 'POST', body: { title: 'No CSRF', price_cents: 100, stock: 1 }, expected: 403 });
    await call(products + '/' + product, { session: a, method: 'PATCH', rev: 1, body: { stock: 9 } });
    await call(products + '/' + product, { session: a, method: 'PATCH', rev: 1, body: { stock: 0 }, expected: 409 });
    await call('/admin/store-reviews', { session: b, expected: 403 });
    sqlite.prepare("INSERT INTO user_roles(user_id,role_id) VALUES(?,'role_admin')").run(b.id);
    await call(products, { session: b, expected: 404 });
    await call('/stores/' + store + '/finance/instruments', { session: b, expected: 404 });
    await call('/stores/' + store + '/payments/transactions', { session: b, expected: 404 });
    sqlite.prepare("INSERT INTO store_member_permissions(store_id,user_id,permission_key) VALUES(?,?,'products.read')").run(store,b.id);
    await call(products, { session: b, expected: 404 });
    sqlite.prepare("INSERT INTO store_members(store_id,user_id,role) VALUES(?,?,'store_staff')").run(store,b.id);
    await call(products, { session: b });
    await call(products + '/' + product, { session: b, method: 'PATCH', rev: 2, body: { stock: 0 }, expected: 404 });
    await call('/auth/logout', { session: a, method: 'POST' });
    await call('/me', { session: a, expected: 401 });
    await call('/auth/login', { method: 'POST', body: { email: a.email, password: a.password } });
    for (let i = 0; i < 5; i++) await call('/auth/password/forgot', { method: 'POST', body: { email: 'unknown@example.invalid' } });
    await call('/auth/password/forgot', { method: 'POST', body: { email: 'unknown@example.invalid' }, expected: 429 });
    for (let i = 0; i < 3; i++) await call('/auth/email/resend', { method: 'POST', body: { email: 'unknown@example.invalid' } });
    await call('/auth/email/resend', { method: 'POST', body: { email: 'unknown@example.invalid' }, expected: 429 });
    assert.equal(sqlite.prepare('PRAGMA foreign_key_check').all().length, 0);
    console.log('PASS: ' + (legacy ? 'legacy-compatible' : 'fresh canonical') + ' schema; register/login, store/product persistence, CSRF, revision, cross-tenant read/write, admin isolation, orphaned grant, logout and auth email throttling.');
  } finally { sqlite.close(); }
}

await run();
await run(true);
