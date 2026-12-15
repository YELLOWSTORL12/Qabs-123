import test from 'node:test';
import assert from 'node:assert/strict';
import { scopedStore } from '../infrastructure/cloudflare/worker-template/src/index.mjs';

const stores = [
  { id: 'store-a', owner_user_id: 'tenant-owner-a', name: 'A' },
  { id: 'store-b', owner_user_id: 'tenant-owner-b', name: 'B' }
];
const memberships = [
  { store_id: 'store-a', user_id: 'staff-a' }
];
const grants = [
  { store_id: 'store-a', user_id: 'staff-a', permission_key: 'products.read' },
  { store_id: 'store-a', user_id: 'staff-a', permission_key: 'orders.read' }
];

function database() {
  return {
    prepare(sql) {
      assert.match(sql, /FROM stores s/);
      assert.match(sql, /s\.owner_user_id=\?/);
      assert.match(sql, /FROM store_member_permissions sm/);
      assert.match(sql, /JOIN store_members membership ON membership.store_id=sm.store_id AND membership.user_id=sm.user_id/);
      return {
        args: [],
        bind(...args) { this.args = args; return this; },
        async first() {
          const [storeId, ownerId, memberId, permissionA, permissionB] = this.args;
          const store = stores.find(row => row.id === storeId);
          if (!store) return null;
          const isOwner = store.owner_user_id === ownerId;
          const hasGrant = grants.some(row =>
            row.store_id === store.id &&
            row.user_id === memberId &&
            memberships.some(member => member.store_id === row.store_id && member.user_id === row.user_id) &&
            (permissionA == null || row.permission_key === permissionB)
          );
          return isOwner || hasGrant ? store : null;
        }
      };
    }
  };
}

test('tenant owner can access only their own store', async () => {
  assert.equal((await scopedStore(database(), { id: 'tenant-owner-a', role: 'customer' }, 'store-a', 'products.read'))?.id, 'store-a');
  assert.equal(await scopedStore(database(), { id: 'tenant-owner-a', role: 'customer' }, 'store-b', 'products.read'), null);
});

test('global owner/admin roles do not bypass store membership', async () => {
  assert.equal(await scopedStore(database(), { id: 'platform-admin', role: 'admin' }, 'store-a', 'products.read'), null);
  assert.equal(await scopedStore(database(), { id: 'platform-owner', role: 'owner' }, 'store-b', 'orders.manage'), null);
  assert.equal(await scopedStore(database(), { id: 'root', role: 'super_admin' }, 'store-a', 'products.read'), null);
});

test('store staff can access only permissions explicitly granted in that store', async () => {
  assert.equal((await scopedStore(database(), { id: 'staff-a', role: 'store_staff' }, 'store-a', 'products.read'))?.id, 'store-a');
  assert.equal((await scopedStore(database(), { id: 'staff-a', role: 'store_staff' }, 'store-a', 'orders.read'))?.id, 'store-a');
  assert.equal(await scopedStore(database(), { id: 'staff-a', role: 'store_staff' }, 'store-a', 'orders.manage'), null);
  assert.equal(await scopedStore(database(), { id: 'staff-a', role: 'store_staff' }, 'store-b', 'products.read'), null);
});

test('missing session identity or store ID fails closed', async () => {
  assert.equal(await scopedStore(database(), { role: 'admin' }, 'store-a'), null);
  assert.equal(await scopedStore(database(), { id: 'tenant-owner-a' }, ''), null);
});


test('orphaned permission rows do not grant tenant access without a store membership', async () => {
  grants.push({ store_id: 'store-a', user_id: 'orphan-staff', permission_key: 'products.read' });
  try {
    assert.equal(await scopedStore(database(), { id: 'orphan-staff', role: 'store_staff' }, 'store-a', 'products.read'), null);
  } finally {
    grants.pop();
  }
});
