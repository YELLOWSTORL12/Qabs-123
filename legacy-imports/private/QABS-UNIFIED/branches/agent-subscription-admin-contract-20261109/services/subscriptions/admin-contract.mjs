import { AuthorizationError, isOperationsPrincipal, requirePrincipal, requireTenantMembership } from '../../packages/permissions/index.mjs';

export const SUBSCRIPTION_TRANSITIONS = Object.freeze({
  trialing: Object.freeze(['active', 'canceled']),
  active: Object.freeze(['past_due', 'canceled']),
  past_due: Object.freeze(['active', 'canceled']),
  canceled: Object.freeze([]),
});
const STATUSES = new Set(Object.keys(SUBSCRIPTION_TRANSITIONS));
const SAFE_IDENTIFIER = /^[A-Za-z0-9._:-]{1,128}$/;

export class SubscriptionContractError extends Error {
  constructor(code, status = 409) { super(code); this.name = 'SubscriptionContractError'; this.code = code; this.status = status; }
}

function strictObject(value, allowed, code) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some((key) => !allowed.has(key))) {
    throw new SubscriptionContractError(code, 400);
  }
  return value;
}

export function authorizeSubscriptionAdmin(principal, tenantId) {
  requirePrincipal(principal);
  if (typeof tenantId !== 'string' || !SAFE_IDENTIFIER.test(tenantId)) throw new SubscriptionContractError('INVALID_TENANT', 400);
  if (isOperationsPrincipal(principal)) return Object.freeze({ tenantId, role: 'operations' });
  try {
    const membership = requireTenantMembership(principal, tenantId, new Set(['owner', 'manager']));
    return Object.freeze({ tenantId, role: membership.canonicalRole });
  } catch (error) {
    if (error instanceof AuthorizationError) throw new SubscriptionContractError('FORBIDDEN', 403);
    throw error;
  }
}

export function normalizeSubscriptionRecord(input) {
  strictObject(input, new Set(['subscriptionId', 'tenantId', 'planCode', 'status', 'revision', 'currentPeriodEnd', 'cancelAtPeriodEnd', 'createdAt', 'updatedAt']), 'INVALID_SUBSCRIPTION');
  for (const key of ['subscriptionId', 'tenantId', 'planCode', 'revision', 'currentPeriodEnd', 'createdAt', 'updatedAt']) {
    if (typeof input[key] !== 'string' || !SAFE_IDENTIFIER.test(input[key])) throw new SubscriptionContractError('INVALID_SUBSCRIPTION', 400);
  }
  if (!STATUSES.has(input.status) || typeof input.cancelAtPeriodEnd !== 'boolean') throw new SubscriptionContractError('INVALID_SUBSCRIPTION', 400);
  return Object.freeze({ ...input });
}

export function projectSubscriptionForAdmin(principal, record) {
  const normalized = normalizeSubscriptionRecord(record);
  authorizeSubscriptionAdmin(principal, normalized.tenantId);
  return Object.freeze({
    subscriptionId: normalized.subscriptionId,
    tenantId: normalized.tenantId,
    planCode: normalized.planCode,
    status: normalized.status,
    revision: normalized.revision,
    currentPeriodEnd: normalized.currentPeriodEnd,
    cancelAtPeriodEnd: normalized.cancelAtPeriodEnd,
    createdAt: normalized.createdAt,
    updatedAt: normalized.updatedAt,
  });
}

export function transitionSubscriptionForAdmin(principal, record, { expectedRevision, nextStatus, now = new Date().toISOString() } = {}) {
  const normalized = normalizeSubscriptionRecord(record);
  authorizeSubscriptionAdmin(principal, normalized.tenantId);
  if (typeof expectedRevision !== 'string' || expectedRevision !== normalized.revision) throw new SubscriptionContractError('STALE_REVISION', 409);
  if (typeof nextStatus !== 'string' || !SUBSCRIPTION_TRANSITIONS[normalized.status]?.includes(nextStatus)) throw new SubscriptionContractError('INVALID_TRANSITION', 409);
  const operationsOnly = nextStatus === 'active' || nextStatus === 'past_due';
  if (operationsOnly && !isOperationsPrincipal(principal)) throw new SubscriptionContractError('FORBIDDEN', 403);
  if (typeof now !== 'string' || !now || now <= normalized.updatedAt) throw new SubscriptionContractError('INVALID_CLOCK', 400);
  return Object.freeze({
    ...normalized,
    status: nextStatus,
    revision: now,
    updatedAt: now,
    cancelAtPeriodEnd: nextStatus === 'canceled' ? true : normalized.cancelAtPeriodEnd,
  });
}
