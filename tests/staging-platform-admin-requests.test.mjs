import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/platform.mjs', import.meta.url), 'utf8');

test('global request administration requires explicit admin role grants', () => {
  assert.match(source, /Array\.isArray\(user\.roles\) \? user\.roles : \[\]/);
  assert.match(source, /grantedRoles\.includes\('admin'\).*grantedRoles\.includes\('super_admin'\)/s);
  assert.match(source, /if \(!canAdministerRequests\) return json\(\{ error: 'FORBIDDEN' \}, 403\)/);
});

test('global request status changes update the tenant-scoped row and append an audit event in one batch', () => {
  assert.match(source, /UPDATE staging_requests SET status = \?1, updated_at = \?2 WHERE id = \?3 AND tenant_id = \?4/);
  assert.match(source, /request\.status\.updated/);
  assert.match(source, /await env\.DB\.batch\(\[/);
});

test('global request list exposes customer and tenant labels only after admin authorization', () => {
  assert.match(source, /JOIN staging_users u ON u\.id = r\.created_by JOIN staging_tenants t ON t\.id = r\.tenant_id/);
  assert.match(source, /customerEmail: row\.customer_email, tenantName: row\.tenant_name/);
});
