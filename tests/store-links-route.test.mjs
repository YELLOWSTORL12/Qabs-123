import test from 'node:test';
import assert from 'node:assert/strict';
import { storeLinksRoute } from '../infrastructure/cloudflare/workers/qabs-digital-portal-staging/store-links.mjs';

const projectId = '11111111-1111-4111-8111-111111111111';
const storeId = '22222222-2222-4222-8222-222222222222';

function setup(commerceStores) {
  const project = {
    id: projectId,
    name: 'Qabs Demo',
    status: 'active',
    project_revision: 3,
    store_id: storeId,
    link_status: 'linked',
    link_revision: 1
  };
  const env = {
    APP_ORIGIN: 'https://portal.qabs1.store',
    DB: {
      prepare() {
        return { bind() { return { all: async () => ({ results: [project] }) }; } };
      }
    },
    COMMERCE: {
      async fetch(request) {
        assert.equal(new URL(request.url).pathname, '/api/stores');
        return Response.json({ stores: commerceStores });
      }
    }
  };
  const helpers = {
    user: async () => ({ id: 'studio-owner' }),
    json: (value, status = 200) => Response.json(value, { status }),
    read: async () => ({}),
    rate: async () => {}
  };
  return { env, helpers };
}

test('store-link API does not expose management when the original commerce session is absent', async () => {
  const { env, helpers } = setup([{ id: storeId, name: 'Qabs store', slug: 'qabs-store', status: 'active' }]);
  const request = new Request('https://portal.qabs1.store/studio/api/store-workspace');
  const response = await storeLinksRoute(request, env, '/api/store-workspace', helpers);
  const data = await response.json();

  assert.equal(data.commerce_state, 'sign_in_required');
  assert.equal(data.projects[0].link_verified, false);
  assert.equal(data.projects[0].management, null);
  assert.deepEqual(data.stores, []);
});

test('store-link API exposes owner-scoped management only after the commerce service confirms ownership', async () => {
  const { env, helpers } = setup([{ id: storeId, name: 'Qabs store', slug: 'qabs-store', status: 'active' }]);
  const request = new Request('https://portal.qabs1.store/studio/api/store-workspace', {
    headers: { cookie: 'qs_session=' + 'a'.repeat(64) }
  });
  const response = await storeLinksRoute(request, env, '/api/store-workspace', helpers);
  const data = await response.json();

  assert.equal(data.commerce_state, 'verified_session');
  assert.equal(data.projects[0].link_verified, true);
  assert.equal(data.projects[0].management.products, '/stores/products?store=' + storeId);
  assert.equal(data.accounts_merged, false);
  assert.equal(data.payments_activated, false);
  assert.equal(data.publication_activated, false);
});
