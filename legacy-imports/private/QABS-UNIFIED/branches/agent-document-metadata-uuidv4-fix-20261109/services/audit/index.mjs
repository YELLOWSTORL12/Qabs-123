const AUDIT_RESULTS = new Set(['unauthenticated', 'forbidden', 'success', 'failure']);
const SAFE_IDENTIFIER = /^[A-Za-z0-9._:-]{1,128}$/;

export function createLocalAuditEvent({ actorId, action, tenantId = null, requestId = null, result, occurredAt = new Date().toISOString() }) {
  if (typeof actorId !== 'string' || !SAFE_IDENTIFIER.test(actorId)) throw new TypeError('INVALID_AUDIT_ACTOR');
  if (action !== 'service_request.list') throw new TypeError('INVALID_AUDIT_ACTION');
  if (tenantId !== null && (typeof tenantId !== 'string' || !SAFE_IDENTIFIER.test(tenantId))) throw new TypeError('INVALID_AUDIT_TENANT');
  if (requestId !== null && (typeof requestId !== 'string' || !SAFE_IDENTIFIER.test(requestId))) throw new TypeError('INVALID_AUDIT_REQUEST');
  if (!AUDIT_RESULTS.has(result)) throw new TypeError('INVALID_AUDIT_RESULT');
  if (typeof occurredAt !== 'string' || !occurredAt) throw new TypeError('INVALID_AUDIT_TIME');
  return Object.freeze({ actorId, action, tenantId, requestId, result, occurredAt });
}

export async function emitLocalAudit(sink, event) {
  if (typeof sink === 'function') await sink(event);
}
