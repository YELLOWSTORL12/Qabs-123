import { AuthorizationError, requirePrincipal, requireTenantMembership } from '../../packages/permissions/index.mjs';

export class ServiceRequestError extends Error {
  constructor(code) {
    super(code);
    this.name = 'ServiceRequestError';
    this.code = code;
  }
}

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

const operationsRoles = new Set(['admin', 'operations', 'super_admin']);

function isOperations(principal) {
  return Array.isArray(principal?.roles) && principal.roles.some((role) => operationsRoles.has(role));
}

function assertTenantAccess(principal, request) {
  requirePrincipal(principal);
  try {
    requireTenantMembership(principal, request.tenantId);
  } catch (error) {
    if (error instanceof AuthorizationError && isOperations(principal)) return;
    throw error;
  }
}

export function createServiceRequest(principal, tenantId, input, now = new Date().toISOString()) {
  requirePrincipal(principal);
  requireTenantMembership(principal, tenantId, new Set(['owner', 'manager', 'staff', 'viewer']));
  if (!input || typeof input.serviceKey !== 'string' || input.serviceKey.length === 0) {
    throw new ServiceRequestError('INVALID_INPUT');
  }
  return {
    id: `req_${crypto.randomUUID()}`,
    tenantId,
    requesterId: principal.id,
    serviceKey: input.serviceKey,
    summary: typeof input.summary === 'string' ? input.summary : '',
    status: 'draft',
    createdAt: now,
    updatedAt: now,
  };
}

export function transitionServiceRequest(principal, request, nextStatus, now = new Date().toISOString()) {
  assertTenantAccess(principal, request);
  if (typeof nextStatus !== 'string' || !transitions.get(request.status)?.has(nextStatus)) {
    throw new ServiceRequestError('INVALID_TRANSITION');
  }
  const customerSubmission = nextStatus === 'submitted' && !isOperations(principal);
  const operationsTransition = !['submitted'].includes(nextStatus) && !isOperations(principal);
  if (customerSubmission && principal.id !== request.requesterId) {
    throw new AuthorizationError('FORBIDDEN');
  }
  if (operationsTransition) throw new AuthorizationError('FORBIDDEN');
  return { ...request, status: nextStatus, updatedAt: now };
}
