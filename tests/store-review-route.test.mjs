import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../infrastructure/cloudflare/worker-template/src/index.mjs';

// The admin review route regex must match the exact path produced by the
// studio API client. A malformed pattern here previously caused every review
// POST to fall through to 404, breaking the store approval lifecycle (#240).
const REVIEW_PATH = '/studio/api/admin/store-drafts/store-123/review';
const ORIGIN = 'https://preview.example.test';

function reviewRequest({ origin = ORIGIN, body = { action: 'approve' } } = {}) {
  return new Request(`${ORIGIN}${REVIEW_PATH}`, {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

test('admin review route matches and fails closed without a D1 binding', async () => {
  const response = await worker.fetch(reviewRequest(), { APP_ORIGIN: ORIGIN });
  assert.equal(response.status, 503);
  assert.equal((await response.json()).error, 'auth_database_unavailable');
});

test('admin review route rejects cross-origin requests before touching D1', async () => {
  const env = {
    APP_ORIGIN: ORIGIN,
    DB: {
      prepare() { throw new Error('review_must_not_touch_database_before_origin_check'); },
    },
  };
  const response = await worker.fetch(
    reviewRequest({ origin: 'https://attacker.example.test' }),
    env,
  );
  assert.equal(response.status, 403);
  assert.equal((await response.json()).error, 'origin_not_allowed');
});

test('admin review route requires an authenticated session', async () => {
  const db = { prepare() { return { bind() { return this; }, first: async () => null, all: async () => ({ results: [] }) }; } };
  const response = await worker.fetch(reviewRequest(), { APP_ORIGIN: ORIGIN, DB: db });
  assert.equal(response.status, 401);
  assert.equal((await response.json()).error, 'authentication_required');
});

test('non-review paths still return 404 (route table is not over-matching)', async () => {
  const response = await worker.fetch(
    new Request(`${ORIGIN}/studio/api/admin/store-drafts/store-123/not-review`, {
      method: 'POST',
      headers: { Origin: ORIGIN, 'Content-Type': 'application/json' },
      body: '{}',
    }),
    { APP_ORIGIN: ORIGIN },
  );
  assert.equal(response.status, 404);
});
