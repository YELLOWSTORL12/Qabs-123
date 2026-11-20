export class AuthorizationError extends Error {
  constructor(code) {
    super(code);
    this.name = 'AuthorizationError';
    this.code = code;
  }
}

export const TENANT_ROLES = Object.freeze({ owner: 'owner', manager: 'manager', member: 'member' });
const LEGACY_ROLE_ALIASES = new Map([['staff', 'member'], ['viewer', 'member']]);
const TENANT_MEMBERSHIP_ROLES = new Set(['owner', 'manager', 'member', 'staff', 'viewer']);
const OPERATIONS_ROLES = new Set(['admin', 'operations', 'super_admin']);

export function normalizeTenantRole(role) {
  if (TENANT_ROLES[role]) return role;
  return LEGACY_ROLE_ALIASES.get(role) || null;
}

export function tenantRoleOf(membership) {
  return normalizeTenantRole(membership?.role);
}

export function requirePrincipal(principal) {
  if (!principal || typeof principal.id !== 'string' || principal.id.length === 0) {
    throw new AuthorizationError('UNAUTHENTICATED');
  }
  return principal;
}

export function requireTenantMembership(principal, tenantId, allowedRoles = TENANT_MEMBERSHIP_ROLES) {
  requirePrincipal(principal);
  if (typeof tenantId !== 'string' || tenantId.length === 0) {
    throw new AuthorizationError('INVALID_TENANT');
  }
  const membership = principal.memberships?.find((item) => item.tenantId === tenantId);
  const canonicalRole = tenantRoleOf(membership);
  const allowed = new Set(allowedRoles);
  const roleAllowed = Boolean(membership && (allowed.has(membership.role) || allowed.has(canonicalRole)));
  if (!membership || !canonicalRole || !roleAllowed) {
    throw new AuthorizationError('FORBIDDEN');
  }
  return { ...membership, canonicalRole };
}

export function authorizeTenantRecord(principal, tenantId, record, allowedRoles = TENANT_MEMBERSHIP_ROLES) {
  requireTenantMembership(principal, tenantId, allowedRoles);
  if (!record || record.tenantId !== tenantId) {
    throw new AuthorizationError('NOT_FOUND');
  }
  return record;
}

export function isOperationsPrincipal(principal) {
  const roles = [...(principal?.globalRoles || []), ...(principal?.roles || [])];
  return Array.isArray(roles) && roles.some((role) => OPERATIONS_ROLES.has(role));
}

export function requireOperations(principal) {
  requirePrincipal(principal);
  if (!isOperationsPrincipal(principal)) throw new AuthorizationError('FORBIDDEN');
  return principal;
}

export function canManageTenant(principal, tenantId) {
  try {
    requireTenantMembership(principal, tenantId, new Set(['owner', 'manager']));
    return true;
  } catch (error) {
    if (error instanceof AuthorizationError) return false;
    throw error;
  }
}
