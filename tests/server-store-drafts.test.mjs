import test from 'node:test';
import assert from 'node:assert/strict';
import { mapServerStoreDrafts } from '../src/utils/server-store-drafts.mjs';

const profile = { id: 'user-123', email: 'OWNER@EXAMPLE.TEST', displayName: 'Store Owner' };

test('maps server-owned store records to the authenticated owner with non-live defaults', () => {
  const [store] = mapServerStoreDrafts([{
    id: 'store-server-1',
    name: 'My QABS Store',
    slug: 'my-qabs-store-abc123',
    status: 'submitted',
    review_note: 'Add the missing business details',
    created_at: '2026-12-01T12:30:00.000Z'
  }], profile);

  assert.equal(store.id, 'store-server-1');
  assert.equal(store.ownerId, profile.id);
  assert.equal(store.ownerEmail, 'owner@example.test');
  assert.equal(store.ownerName, 'Store Owner');
  assert.equal(store.subdomain, 'my-qabs-store-abc123.qabs1.store');
  assert.equal(store.status, 'pending_approval');
  assert.equal(store.approvalStatus, 'pending_review');
  assert.equal(store.adminFeedback, 'Add the missing business details');
  assert.equal(store.createdAt, '2026-12-01');
  assert.equal(store.paymentConnected, false);
  assert.equal(store.paymentApprovalStatus, 'unconfigured');
  assert.equal(store.productsCount, 0);
  assert.equal(store.totalRevenue, 0);
});

test('maps lifecycle states conservatively without claiming a live storefront', () => {
  const mapped = mapServerStoreDrafts([
    { id: 'a', name: 'Approved Store', slug: 'approved-store-123', status: 'approved' },
    { id: 'b', name: 'Published Store', slug: 'published-store-123', status: 'published' },
    { id: 'c', name: 'Changes Store', slug: 'changes-store-123', status: 'changes_requested' },
    { id: 'd', name: 'Suspended Store', slug: 'suspended-store-123', status: 'suspended' }
  ], profile);

  assert.deepEqual(mapped.map(store => store.approvalStatus), ['approved', 'approved_published', 'changes_requested', 'rejected']);
  assert.ok(mapped.every(store => store.status !== 'active'));
});

test('maps admin review queue records to the actual merchant owner', () => {
  const [store] = mapServerStoreDrafts([{
    id: 'review-1',
    owner_id: 'merchant-42',
    email: 'merchant@example.test',
    name: 'Merchant Store',
    status: 'submitted',
    created_at: '2026-12-02T00:00:00.000Z'
  }], { id: 'admin-1', email: 'admin@example.test', role: 'admin' });

  assert.equal(store.ownerId, 'merchant-42');
  assert.equal(store.ownerEmail, 'merchant@example.test');
  assert.equal(store.ownerName, 'merchant');
  assert.equal(store.approvalStatus, 'pending_review');
});
test('rejects malformed server records and missing session identity', () => {
  const [fallback] = mapServerStoreDrafts([{ id: 'x', name: 'Bad', slug: 'bad slug' }], profile);
  assert.equal(fallback.subdomain, 'bad-x.qabs1.store');
  assert.deepEqual(mapServerStoreDrafts([{ id: 'x', name: 'Valid', slug: 'valid-123' }], { id: 'user-1' }), []);
  assert.deepEqual(mapServerStoreDrafts(null, profile), []);
});
test('derives a stable non-live placeholder slug when the Worker omits a persisted slug', () => {
  const row = {
    id: '550e8400-e29b-41d4-a716-446655440000',
    name: 'متجر قبس Fashion',
    template_key: 'qabs-fashion',
    template_id: 'tpl_tech_dark',
    status: 'draft',
    created_at: '2026-12-02T00:00:00.000Z'
  };
  const [first] = mapServerStoreDrafts([row], profile);
  const [second] = mapServerStoreDrafts([row], profile);
  assert.equal(first.subdomain, second.subdomain);
  assert.match(first.subdomain, /^fashion-[a-f0-9]+[.]qabs1[.]store$/);
  assert.equal(first.templateId, 'tpl_tech_dark');
  assert.equal(first.theme, 'minimal_white');
  assert.equal(first.approvalStatus, 'draft');
});
