import test from 'node:test';
import assert from 'node:assert/strict';
import worker, { sessionCookie } from '../infrastructure/cloudflare/worker-template/src/index.mjs';

function reviewDb(role = 'admin') {
  const state = { writes: [], audits: [], status: 'submitted' };
  const session = {
    session_id: 'synthetic-session',
    csrf_token: 'synthetic-csrf-token',
    expires_at: new Date(Date.now() + 60_000).toISOString(),
    id: 'synthetic-reviewer',
    email: 'reviewer@example.test',
    display_name: 'Synthetic Reviewer',
    business_name: null,
    business_type: 'individual',
    status: 'active',
    role
  };
  const DB = {
    prepare(sql) {
      let values = [];
      return {
        bind(...args) { values = args; return this; },
        async first() {
          if (sql.includes('SELECT s.id AS session_id')) return session;
          if (sql.includes('UPDATE stores SET status=?')) {
            state.writes.push({ sql, values });
            const [nextStatus, note, , storeId] = values;
            if (storeId !== 'synthetic-store' || state.status !== 'submitted') return null;
            state.status = nextStatus;
            return {
              id: storeId,
              owner_user_id: 'synthetic-customer',
              name: 'Synthetic Store',
              slug: 'synthetic-store-123',
              status: nextStatus,
              review_note: note,
              created_at: '2026-12-01T00:00:00.000Z',
              updated_at: new Date().toISOString()
            };
          }
          return null;
        },
        async all() { return { results: [] }; },
        async run() {
          if (sql.includes('INSERT INTO audit_events')) state.audits.push({ sql, values });
          return { success: true };
        }
      };
    }
  };
  return { DB, state };
}

function reviewRequest(action, { csrf = true, role = 'admin' } = {}) {
  const env = { APP_ORIGIN: 'https://preview.example.test', SESSION_COOKIE_NAME: 'qabs_preview_session' };
  const token = 's'.repeat(43);
  const headers = {
    Origin: 'https://preview.example.test',
    Cookie: sessionCookie(token, env).split(';')[0],
    'Content-Type': 'application/json'
  };
  if (csrf) headers['X-CSRF-Token'] = 'synthetic-csrf-token';
  const request = new Request('https://preview.example.test/studio/api/admin/store-drafts/synthetic-store/review', {
    method: 'POST',
    headers,
    body: JSON.stringify(action)
  });
  return { request, env };
}

test('store review denies customer role before any lifecycle write', async () => {
  const { DB, state } = reviewDb('customer');
  const { request, env } = reviewRequest({ action: 'approve' }, { role: 'customer' });
  const response = await worker.fetch(request, { ...env, DB });
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { error: 'store_review_forbidden' });
  assert.equal(state.writes.length, 0);
  assert.equal(state.audits.length, 0);
});

test('store review requires CSRF before attempting a lifecycle write', async () => {
  const { DB, state } = reviewDb('admin');
  const { request, env } = reviewRequest({ action: 'approve' }, { csrf: false });
  const response = await worker.fetch(request, { ...env, DB });
  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { error: 'csrf_rejected' });
  assert.equal(state.writes.length, 0);
  assert.equal(state.audits.length, 0);
});

test('authorized admin approval performs the submitted-to-approved transition and records audit', async () => {
  const { DB, state } = reviewDb('admin');
  const { request, env } = reviewRequest({ action: 'approve', note: 'Verified' });
  const response = await worker.fetch(request, { ...env, DB });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.store.id, 'synthetic-store');
  assert.equal(body.store.status, 'approved');
  assert.equal(state.status, 'approved');
  assert.equal(state.writes.length, 1);
  assert.match(state.writes[0].sql, /status IN \(\?\)/);
  assert.deepEqual(state.writes[0].values.slice(0, 4), ['approved', 'Verified', state.writes[0].values[2], 'synthetic-store']);
  assert.equal(state.audits.length, 1);
  assert.equal(state.audits[0].values[2], 'store.review.approve');
  assert.equal(state.audits[0].values[5], 'success');
});

test('store review rejects a second approval after the state has transitioned', async () => {
  const { DB, state } = reviewDb('owner');
  state.status = 'approved';
  const { request, env } = reviewRequest({ action: 'approve' });
  const response = await worker.fetch(request, { ...env, DB });
  assert.equal(response.status, 409);
  assert.deepEqual(await response.json(), { error: 'store_not_found_or_invalid_transition' });
  assert.equal(state.audits.length, 0);
});
