import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import worker, { hashPassword } from '../infrastructure/cloudflare/worker-template/src/index.mjs';

// Real SQLite statements on disposable in-memory data; not a Cloudflare D1 test.
function sqliteDb() {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../migrations/0001_qabs_core.sql', import.meta.url), 'utf8'));
  return { raw: db, prepare(sql) { let params = []; return {
    bind(...v) { params = v; return this; },
    async first() { return db.prepare(sql).get(...params) ?? null; },
    async run() { return db.prepare(sql).run(...params); }
  }; } };
}
const origin = 'https://preview.example.test';
function login(email,password) { return new Request(origin + '/studio/api/auth/login', {method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({email,password})}); }

test('only verified active users can log in and existing sessions stop working if verification is removed', async () => {
  const DB = sqliteDb();
  const password = 'synthetic-strong-password-123';
  const hash = await hashPassword(password);
  const insert = DB.raw.prepare('INSERT INTO users(id,email,password_hash,status,email_verified_at,display_name,business_name,business_type) VALUES (?,?,?,?,?,?,?,?)');
  insert.run('verified','verified@example.test',hash,'active','2026-12-01T00:00:00.000Z','Verified',null,'individual');
  insert.run('unverified','unverified@example.test',hash,'active',null,'Unverified',null,'individual');
  insert.run('pending','pending@example.test',hash,'pending',null,'Pending',null,'individual');
  for (const id of ['verified','unverified','pending']) DB.raw.prepare('INSERT INTO user_roles(user_id,role_id) VALUES (?,?)').run(id,'role_customer');
  const env = { APP_ORIGIN:origin, DB };
  for (const email of ['unverified@example.test','pending@example.test']) {
    const response = await worker.fetch(login(email,password),env);
    assert.equal(response.status,401);
    assert.equal(response.headers.get('Set-Cookie'),null);
  }
  assert.equal(DB.raw.prepare('SELECT COUNT(*) AS n FROM sessions').get().n,0);
  const response = await worker.fetch(login('verified@example.test',password),env);
  assert.equal(response.status,200);
  const cookie = response.headers.get('Set-Cookie').split(';',1)[0];
  const profile = () => worker.fetch(new Request(origin + '/studio/api/me',{headers:{Cookie:cookie}}),env);
  assert.equal((await profile()).status,200);
  DB.raw.prepare('UPDATE users SET email_verified_at=NULL WHERE id=?').run('verified');
  assert.equal((await profile()).status,401);
  DB.raw.close();
});
