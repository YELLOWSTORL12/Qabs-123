import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  normalizeEmail,
  validateStoreMemberInput
} from '../infrastructure/cloudflare/worker-template/src/index.mjs';

const workerPath = new URL('../infrastructure/cloudflare/worker-template/src/index.mjs', import.meta.url);
const permissionModulePath = new URL('../infrastructure/cloudflare/worker-template/src/adminPermissions.mjs', import.meta.url);

test('store member input requires an existing-user email, staff role and allowed permissions', () => {
  assert.deepEqual(validateStoreMemberInput({
    email: ' Staff@Example.com ',
    role: 'store_staff',
    permissions: ['products.manage', 'orders.manage', 'orders.manage']
  }, { normalizeEmail }), {
    ok: true,
    email: 'staff@example.com',
    role: 'store_staff',
    permissions: ['products.manage', 'orders.manage']
  });
  assert.equal(validateStoreMemberInput({
    email: 'staff@example.com', role: 'admin', permissions: ['products.manage']
  }, { normalizeEmail }).error, 'invalid_member_role');
  assert.equal(validateStoreMemberInput({
    email: 'staff@example.com', role: 'store_staff', permissions: ['payments.manage']
  }, { normalizeEmail }).error, 'invalid_member_permissions');
  assert.deepEqual(validateStoreMemberInput({ permissions: [] }, { partial: true, normalizeEmail }), {
    ok: true,
    email: undefined,
    role: undefined,
    permissions: []
  });
});

test('worker exposes scoped member management and audit paths', async () => {
  const worker = await readFile(workerPath, 'utf8');
  const module = await readFile(permissionModulePath, 'utf8');
  assert.match(worker, /adminStoreMembersMatch/);
  assert.match(worker, /handleStoreMembers/);
  assert.match(worker, /products\.read/);
  assert.match(worker, /orders\.manage/);
  assert.match(worker, /inventory\.manage/);
  assert.match(worker, /store_member_permissions/);
  assert.match(module, /products\.read/);
  assert.match(module, /inventory\.manage/);
  assert.match(module, /store\.member\.add/);
  assert.match(module, /store\.member\.permissions\.update/);
  assert.match(module, /store\.member\.remove/);
  assert.match(module, /staff_management_forbidden/);
});


test('platform roles cannot manage tenant staff without ownership or staff.manage', async () => {
  const { createStoreMemberHandler } = await import('../infrastructure/cloudflare/worker-template/src/adminPermissions.mjs');
  async function responseFor(role, id, ownerId, permission) {
    const db = { prepare(sql) { return { bind() { return this; }, async first() {
      if (sql.includes('FROM stores')) return { id: 'store-a', owner_user_id: ownerId, name: 'A' };
      if (sql.includes('store_member_permissions')) return permission ? { permission_key: 'staff.manage' } : null;
      return null;
    }, async all() { return { results: [] }; } }; } };
    const handler = createStoreMemberHandler({ json: (body,status=200)=>Response.json(body,{status}), readJson: async()=>({}), mutationSession: async()=>({row:{id,role}}), normalizeEmail });
    return handler(new Request('https://example.test/admin/stores/store-a/members'), {DB:db}, 'store-a');
  }
  assert.equal((await responseFor('admin','platform-admin','tenant-owner',false)).status,403);
  assert.equal((await responseFor('super_admin','root','tenant-owner',false)).status,403);
  assert.equal((await responseFor('customer','tenant-owner','tenant-owner',false)).status,200);
  assert.equal((await responseFor('store_staff','staff','tenant-owner',true)).status,200);
});
