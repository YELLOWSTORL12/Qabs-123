import { AuthorizationError, isOperationsPrincipal, requirePrincipal, requireTenantMembership } from '../../packages/permissions/index.mjs';

export class ServiceRequestError extends Error {
  constructor(code) { super(code); this.name = 'ServiceRequestError'; this.code = code; }
}

const SERVICE_REQUEST_STATUSES = new Set(['draft', 'submitted', 'in_review', 'needs_info', 'approved', 'rejected', 'in_progress', 'completed', 'closed']);

const transitions = new Map([
  ['draft', new Set(['submitted'])],
  ['submitted', new Set(['in_review'])],
  ['in_review', new Set(['needs_info', 'approved', 'rejected'])],
  ['needs_info', new Set(['submitted'])],
  ['approved', new Set(['in_progress'])],
  ['in_progress', new Set(['completed'])],
  ['completed', new Set(['closed'])],
  ['rejected', new Set()],
  ['closed', new Set()],
]);

function assertTenantAccess(principal, request) {
  requirePrincipal(principal);
  try { requireTenantMembership(principal, request.tenantId); }
  catch (error) {
    if (error instanceof AuthorizationError && isOperationsPrincipal(principal)) return;
    throw error;
  }
}

export function authorizeServiceRequestList(principal, { tenantId = null, status = null } = {}) {
  requirePrincipal(principal);
  if (!isOperationsPrincipal(principal)) {
    if (typeof tenantId !== 'string' || tenantId.length === 0) throw new AuthorizationError('TENANT_REQUIRED');
    requireTenantMembership(principal, tenantId, new Set(['owner', 'manager']));
  } else if (tenantId !== null && (typeof tenantId !== 'string' || tenantId.length === 0)) {
    throw new AuthorizationError('INVALID_TENANT');
  }
  if (status !== null && !SERVICE_REQUEST_STATUSES.has(status)) throw new ServiceRequestError('INVALID_STATUS');
  return { tenantId, status };
}

export function createServiceRequest(principal, tenantId, input, now = new Date().toISOString()) {
  requirePrincipal(principal);
  requireTenantMembership(principal, tenantId, new Set(['owner', 'manager', 'member', 'staff', 'viewer']));
  if (!input || typeof input.serviceKey !== 'string' || !/^[a-z0-9._-]{1,80}$/.test(input.serviceKey)) throw new ServiceRequestError('INVALID_INPUT');
  const summary = typeof input.summary === 'string' ? input.summary.trim() : '';
  if (summary.length > 2000) throw new ServiceRequestError('INVALID_INPUT');
  return { id: `req_${crypto.randomUUID()}`, tenantId, requesterId: principal.id, serviceKey: input.serviceKey, summary, status: 'draft', createdAt: now, updatedAt: now };
}

export function transitionServiceRequest(principal, request, nextStatus, now = new Date().toISOString()) {
  assertTenantAccess(principal, request);
  if (typeof nextStatus !== 'string' || !transitions.get(request.status)?.has(nextStatus)) throw new ServiceRequestError('INVALID_TRANSITION');
  const operationsTransition = nextStatus !== 'submitted' && !isOperationsPrincipal(principal);
  if (nextStatus === 'submitted' && !isOperationsPrincipal(principal) && principal.id !== request.requesterId) throw new AuthorizationError('FORBIDDEN');
  if (operationsTransition) throw new AuthorizationError('FORBIDDEN');
  return { ...request, status: nextStatus, updatedAt: now };
}
