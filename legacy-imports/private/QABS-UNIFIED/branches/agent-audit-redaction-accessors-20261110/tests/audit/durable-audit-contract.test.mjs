import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUDIT_COVERED_ACTIONS,
  LocalAuditContract,
  assertAuditEventShape,
  redactAuditEvent,
} from '../../source/audit/local-contract.mjs';

const baseEvent = Object.freeze({
  actorId: 'actor-synthetic', tenantId: 'tenant-a', action: 'request.transition', result: 'success',
  revision: 1, correlationId: 'corr-1', occurredAt: '2026-11-09T00:00:00.000Z',
});
const scope = Object.freeze({ actorId: 'actor-synthetic', tenantId: 'tenant-a' });

test('audit contract allowlists fields and chains integrity', () => {
  const audit = new LocalAuditContract();
  assertAuditEventShape(baseEvent);
  audit.append(baseEvent, scope);
  audit.append({ ...baseEvent, result: 'conflict', revision: 2, correlationId: 'corr-2' }, scope);
  assert.equal(audit.verifyIntegrity(), true);
  assert.equal(audit.read().length, 2);
});

test('returned events are immutable public projections', () => {
  const audit = new LocalAuditContract();
  audit.append(baseEvent, scope);
  const snapshot = audit.read();
  assert(Object.isFrozen(snapshot));
  assert(Object.isFrozen(snapshot[0].event));
  assert.equal('previousHash' in snapshot[0].event, false);
  assert.throws(() => { snapshot[0].event.result = 'success'; }, TypeError);
  assert.equal(audit.verifyIntegrity(), true);
});

test('redaction strips unknown fields while raw append fails closed', () => {
  const redacted = redactAuditEvent({ ...baseEvent, secret: 'placeholder' });
  assert.equal('secret' in redacted, false);
  assertAuditEventShape(redacted);
  const audit = new LocalAuditContract();
  assert.throws(() => audit.append({ ...baseEvent, secret: 'placeholder' }, scope), /AUDIT_ALLOWLIST/);
  const symbolField = Symbol('unlisted');
  const eventWithSymbol = { ...baseEvent, [symbolField]: 'synthetic' };
  assert.throws(() => audit.append(eventWithSymbol, scope), /AUDIT_ALLOWLIST/);
  assert.throws(() => redactAuditEvent(eventWithSymbol), /AUDIT_ALLOWLIST/);
  const hidden = { ...baseEvent };
  let hiddenGetterReads = 0;
  Object.defineProperty(hidden, 'hiddenGetter', {
    enumerable: false,
    get() {
      hiddenGetterReads += 1;
      return 'synthetic';
    },
  });
  assert.throws(() => redactAuditEvent(hidden), /AUDIT_ALLOWLIST/);
  assert.equal(hiddenGetterReads, 0);

  const accessor = { ...baseEvent };
  let actorGetterReads = 0;
  Object.defineProperty(accessor, 'actorId', {
    enumerable: true,
    get() {
      actorGetterReads += 1;
      return baseEvent.actorId;
    },
  });
  assert.throws(() => redactAuditEvent(accessor), /AUDIT_ALLOWLIST/);
  assert.equal(actorGetterReads, 0);

  const inherited = { ...baseEvent };
  delete inherited.actorId;
  Object.setPrototypeOf(inherited, { actorId: baseEvent.actorId });
  assert.throws(() => redactAuditEvent(inherited), /AUDIT_ALLOWLIST/);
});

test('actor and tenant scope are required and must match the event', () => {
  const audit = new LocalAuditContract();
  assert.throws(() => audit.append(baseEvent), /AUDIT_SCOPE_REQUIRED/);
  assert.throws(() => audit.append(baseEvent, { actorId: 'other', tenantId: 'tenant-a' }), /AUDIT_ACTOR_SCOPE/);
  assert.throws(() => audit.append(baseEvent, { actorId: 'actor-synthetic', tenantId: 'tenant-b' }), /AUDIT_TENANT_SCOPE/);
  assert.equal(audit.verifyIntegrity(), true);
});

test('known action families are covered and unknown actions fail closed', () => {
  assert.ok(AUDIT_COVERED_ACTIONS.includes('auth.login'));
  assert.ok(AUDIT_COVERED_ACTIONS.includes('admin.permission_changed'));
  assert.ok(AUDIT_COVERED_ACTIONS.includes('billing.state_changed'));
  const audit = new LocalAuditContract();
  assert.throws(() => audit.append({ ...baseEvent, action: 'unknown.event' }, scope), /AUDIT_UNCOVERED_ACTION/);
});
