import test from 'node:test';
import assert from 'node:assert/strict';
import { buildWorkspaceStorePayload, mapWorkspaceStoreToInstance } from '../src/services/workspaceStoreModel.mjs';

const workspaceId = '123e4567-e89b-12d3-a456-426614174000';
const attemptId = '123e4567-e89b-12d3-a456-426614174001';

test('builds a validated server draft without reserving domains or enabling payments', () => {
  const payload = buildWorkspaceStorePayload({
    workspaceId, attemptId, name: '  Demo Store  ', activity: 'Digital products and software',
    country: 'UK', defaultLanguage: 'both', currency: 'GBP', templateKey: 'digital-store', timeZone: 'Asia/Aden'
  });
  assert.equal(payload.name, 'Demo Store');
  assert.equal(payload.store_setup.kind, 'digital');
  assert.equal(payload.store_setup.language, 'ar');
  assert.equal(payload.store_setup.country, 'GB');
  assert.equal(payload.store_setup.currency, 'GBP');
  assert.equal(payload.store_setup.time_zone, 'Asia/Aden');
  assert.equal('subdomain' in payload, false);
  assert.equal('payment' in payload, false);
});

test('rejects malformed workspace and attempt identifiers before any API call', () => {
  assert.throws(() => buildWorkspaceStorePayload({ workspaceId: 'bad', attemptId, name: 'Demo', activity: 'Retail', country: 'US', currency: 'USD', templateKey: 'classic-store' }), /workspace_id_required/);
  assert.throws(() => buildWorkspaceStorePayload({ workspaceId, attemptId: 'bad', name: 'Demo', activity: 'Retail', country: 'US', currency: 'USD', templateKey: 'classic-store' }), /attempt_id_required/);
});

test('maps a server workspace record as an unpublished draft with no domain or payment connection', () => {
  const store = mapWorkspaceStoreToInstance({
    id: workspaceId, name: 'Server Draft', description: 'Retail', template_key: 'classic-store',
    editor_url: '/studio/storefront-editor/classic-store?draft=123e4567-e89b-12d3-a456-426614174000&edit=1',
    created_at: '2026-11-24T08:00:00.000Z', store_setup: { kind: 'physical', language: 'en', country: 'US', currency: 'USD' },
    published: false, publication_state: 'not_implemented'
  }, { id: 'user-1', name: 'Owner', email: 'owner@example.test' });
  assert.equal(store.id, workspaceId);
  assert.equal(store.editorUrl, '/studio/storefront-editor/classic-store?draft=123e4567-e89b-12d3-a456-426614174000&edit=1');
  assert.equal(store.status, 'draft');
  assert.equal(store.approvalStatus, 'draft');
  assert.equal(store.subdomain, '');
  assert.equal(store.paymentConnected, false);
  assert.equal(store.paymentApprovalStatus, 'unconfigured');
  assert.equal(store.productsCount, 0);
  assert.equal(store.ordersCount, 0);
});

test('rejects external editor URLs when mapping server store records', () => {
  const store = mapWorkspaceStoreToInstance({
    id: workspaceId, name: 'Server Draft', template_key: 'classic-store',
    editor_url: 'https://untrusted.example.test/storefront-editor/classic-store'
  }, { id: 'user-1', name: 'Owner', email: 'owner@example.test' });
  assert.equal(store.editorUrl, null);
});
