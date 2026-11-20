/**
 * Provider-neutral audit contract and in-memory integrity fixture.
 * It is not durable: callers must supply a reviewed durable transaction/outbox before release.
 */
import { createHash } from 'node:crypto';

const KEYS = Object.freeze(['actorId', 'tenantId', 'action', 'result', 'revision', 'correlationId', 'occurredAt']);
const RESULTS = new Set(['success', 'failure', 'forbidden', 'unauthenticated', 'conflict']);
const COVERED_ACTIONS = new Set([
  'auth.login', 'auth.logout', 'auth.session_revoked',
  'tenant.access_granted', 'tenant.access_denied',
  'request.transition', 'admin.permission_changed',
  'data.read', 'data.write', 'data.delete',
  'billing.state_changed', 'storage.object_finalized', 'storage.object_deleted',
  'security.policy_denied',
]);
const IDENTIFIER = /^[A-Za-z0-9._:-]{1,128}$/;

export const AUDIT_EVENT_FIELDS = Object.freeze([...KEYS]);
export const AUDIT_COVERED_ACTIONS = Object.freeze([...COVERED_ACTIONS]);

function canonical(event) {
  return JSON.stringify([...KEYS, 'previousHash'].map((key) => [key, event[key]]));
}
function freezeEvent(event) {
  return Object.freeze({ ...event });
}
// Capture own data properties once. Never read caller-controlled values via get.
function captureEvent(input, redact = false) {
  if (!input || typeof input !== 'object') throw new TypeError('AUDIT_EVENT_REQUIRED');
  const descriptors = new Map();
  for (const key of Reflect.ownKeys(input)) {
    const descriptor = Object.getOwnPropertyDescriptor(input, key);
    if (typeof key !== 'string' || !descriptor || !descriptor.enumerable) throw new TypeError('AUDIT_ALLOWLIST');
    descriptors.set(key, descriptor);
  }
  if (!redact && (descriptors.size !== KEYS.length || !KEYS.every((key) => descriptors.has(key)))) throw new TypeError('AUDIT_ALLOWLIST');
  for (const key of KEYS) {
    const descriptor = descriptors.get(key);
    if (!descriptor || !Object.hasOwn(descriptor, 'value')) throw new TypeError('AUDIT_ACCESSOR');
  }
  return Object.fromEntries(KEYS.map((key) => [key, descriptors.get(key).value]));
}
function validate(input) {
  const event = captureEvent(input);
  for (const key of ['actorId', 'tenantId', 'action', 'correlationId']) {
    if (typeof event[key] !== 'string' || !IDENTIFIER.test(event[key])) throw new TypeError(`AUDIT_INVALID_${key.toUpperCase()}`);
  }
  if (!COVERED_ACTIONS.has(event.action)) throw new TypeError('AUDIT_UNCOVERED_ACTION');
  if (!RESULTS.has(event.result) || !Number.isInteger(event.revision) || event.revision < 0) throw new TypeError('AUDIT_INVALID_VALUE');
  if (typeof event.occurredAt !== 'string' || !event.occurredAt) throw new TypeError('AUDIT_INVALID_TIME');
  return event;
}
function validateScope(scope) {
  if (!scope || typeof scope !== 'object') throw new TypeError('AUDIT_SCOPE_REQUIRED');
  const keys = ['actorId', 'tenantId'];
  const descriptors = keys.map((key) => Object.getOwnPropertyDescriptor(scope, key));
  for (let i = 0; i < keys.length; i++) {
    if (!descriptors[i] || !descriptors[i].enumerable || !Object.hasOwn(descriptors[i], 'value')) throw new TypeError(`AUDIT_INVALID_SCOPE_${keys[i].toUpperCase()}`);
  }
  const snapshot = Object.fromEntries(keys.map((key, i) => [key, descriptors[i].value]));
  for (const key of keys) {
    if (typeof snapshot[key] !== 'string' || !IDENTIFIER.test(snapshot[key])) throw new TypeError(`AUDIT_INVALID_SCOPE_${key.toUpperCase()}`);
  }
  return snapshot;
}

/** Strip non-contract fields before validation; append still fails closed on unredacted input. */
export function redactAuditEvent(input) {
  return freezeEvent(captureEvent(input, true));
}

export class LocalAuditContract {
  #events = [];
  #lastHash = 'GENESIS';

  append(event, scope) {
    event = validate(event);
    scope = validateScope(scope);
    if (event.actorId !== scope.actorId) throw new TypeError('AUDIT_ACTOR_SCOPE');
    if (event.tenantId !== scope.tenantId) throw new TypeError('AUDIT_TENANT_SCOPE');
    const stored = freezeEvent({ ...event, previousHash: this.#lastHash });
    const hash = createHash('sha256').update(canonical(stored)).digest('hex');
    this.#events.push(Object.freeze({ event: stored, hash }));
    this.#lastHash = hash;
    return Object.freeze({ hash, index: this.#events.length - 1 });
  }

  /** Public immutable projection deliberately omits the internal chain link. */
  read() {
    return Object.freeze(this.#events.map(({ event, hash }) => Object.freeze({
      event: freezeEvent(Object.fromEntries(KEYS.map((key) => [key, event[key]]))),
      hash,
    })));
  }

  verifyIntegrity() {
    let previousHash = 'GENESIS';
    for (const { event, hash } of this.#events) {
      if (event.previousHash !== previousHash) return false;
      const expected = createHash('sha256').update(canonical(event)).digest('hex');
      if (hash !== expected) return false;
      previousHash = hash;
    }
    return true;
  }
}

export function assertAuditEventShape(event) {
  validate(event);
  return true;
}
