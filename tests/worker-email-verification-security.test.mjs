import test from 'node:test';
import assert from 'node:assert/strict';
import worker, { hashPassword } from '../infrastructure/cloudflare/worker-template/src/index.mjs';
const origin = 'https://preview.example.test';
const password = 'synthetic-passphrase-123';
const req = (path, options = {}) => new Request(`${origin}/studio/api${path}`, options);
function dbFor(user) {
  const queries = [];
  return {
    queries,
    prepare(query) {
      queries.push(query);
      return {
        bind() { return this; },
        async first() {
          if (query.includes('auth_rate_limits')) return { attempts: 1 };
          if (query.startsWith('SELECT id,password_hash,status,email_verified_at FROM users')) return user;
          if (query.includes('FROM sessions s')) return query.includes('u.email_verified_at IS NOT NULL') && !user.email_verified_at ? null : { ...user, session_id:'synthetic',csrf_token:'csrf',role:'customer' };
          throw new Error('Unexpected query');
        },
        async run() { return { success: true }; }
      };
    }
  };
}
function login(db) {
  return worker.fetch(req('/auth/login', {method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({email:'person@example.test',password})}), {APP_ORIGIN:origin,DB:db});
}
test('an active but unverified user cannot log in', async () => {
  const db = dbFor({id:'u',status:'active',email_verified_at:null,password_hash:await hashPassword(password)});
  const response = await login(db);
  assert.equal(response.status,401);
  assert.equal((await response.json()).error,'invalid_credentials');
  assert.equal(db.queries.some(q => q.startsWith('INSERT INTO sessions')),false);
});
test('an active verified user can log in', async () => {
  const db = dbFor({id:'u',status:'active',email_verified_at:'2026-01-01T00:00:00.000Z',password_hash:await hashPassword(password)});
  const response = await login(db);
  assert.equal(response.status,200);
  assert.match(response.headers.get('set-cookie'),/HttpOnly/);
});
test('sessions require verified email on both new and legacy me paths', async () => {
  const db = dbFor({id:'u',status:'active',email_verified_at:null});
  for (const path of ['/auth/me','/me']) {
    const response = await worker.fetch(req(path,{headers:{Cookie:`qabs_preview_session=${'A'.repeat(43)}`}}),{APP_ORIGIN:origin,DB:db});
    assert.equal(response.status,401);
  }
  const sessionQueries=db.queries.filter(q=>q.includes('FROM sessions s'));
  assert.equal(sessionQueries.length,2);
  assert.ok(sessionQueries.every(q=>q.includes('u.email_verified_at IS NOT NULL')));
});
test('both me routes preserve the verified session profile', async () => {
  const db = dbFor({id:'u',email:'person@example.test',status:'active',email_verified_at:'2026-01-01T00:00:00.000Z'});
  for (const path of ['/auth/me','/me']) {
    const response = await worker.fetch(req(path,{headers:{Cookie:`qabs_preview_session=${'A'.repeat(43)}`}}),{APP_ORIGIN:origin,DB:db});
    assert.equal(response.status,200);
    assert.equal((await response.json()).role,'customer');
  }
});
