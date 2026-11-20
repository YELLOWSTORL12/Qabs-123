import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizeTenantRole } from '../../packages/permissions/index.mjs';
import { TENANT_ROLE_MIGRATION_PLAN } from './fixtures/tenant-role-migration-plan.mjs';

const schema = readFileSync(
  new URL('../../apps/staging-journey/schema.sql', import.meta.url),
  'utf8',
);
const mapper = readFileSync(
  new URL('../../packages/permissions/index.mjs', import.meta.url),
  'utf8',
);

test('migration compatibility plan is ordered, frozen, and non-executable', () => {
  assert.equal(TENANT_ROLE_MIGRATION_PLAN.executable, false);
  assert.deepEqual(
    TENANT_ROLE_MIGRATION_PLAN.phases.map(({ name }) => name),
    ['preflight', 'backfill', 'dual-read', 'rollback'],
  );
  for (const phase of TENANT_ROLE_MIGRATION_PLAN.phases) {
    assert.ok(phase.requiredChecks.length >= 3);
    assert.ok(Object.isFrozen(phase));
  }
  assert.ok(Object.isFrozen(TENANT_ROLE_MIGRATION_PLAN));
  assert.match(
    TENANT_ROLE_MIGRATION_PLAN.phases[0].requiredChecks.join(' '),
    /backup|snapshot/,
  );
  assert.match(
    TENANT_ROLE_MIGRATION_PLAN.phases[3].requiredChecks.join(' '),
    /no member rows|snapshot/,
  );
});

test('plan preserves legacy values and requires canonical member only after expansion', () => {
  assert.deepEqual(
    [...TENANT_ROLE_MIGRATION_PLAN.sourceRoles],
    ['owner', 'manager', 'staff', 'viewer'],
  );
  assert.deepEqual(
    [...TENANT_ROLE_MIGRATION_PLAN.targetRoles],
    ['owner', 'manager', 'member', 'staff', 'viewer'],
  );
  assert.match(schema, /role TEXT NOT NULL CHECK \(role IN \('owner', 'manager', 'member', 'staff', 'viewer'\)\)/);
  assert.match(mapper, /LEGACY_ROLE_ALIASES/);
  assert.equal(normalizeTenantRole('member'), 'member');
  assert.equal(normalizeTenantRole('staff'), 'member');
  assert.equal(normalizeTenantRole('viewer'), 'member');
});

test('compatibility fixture contains no execution hook or external binding', () => {
  const fixture = readFileSync(
    new URL('./fixtures/tenant-role-migration-plan.mjs', import.meta.url),
    'utf8',
  );
  assert.doesNotMatch(fixture, /\b(fetch|execute|migrate|put|delete|update|insert)\s*\(/i);
  assert.doesNotMatch(fixture, /\b(D1|R2|Cloudflare|process\.env)\s*[.=({]/);
});
