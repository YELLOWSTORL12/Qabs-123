// Synthetic reference experiment only: NOT an authentication or authorization service.
// An actual application must independently authenticate principals and enforce
// tenant boundaries at every API, database, storage and background-job boundary.
export class PolicyError extends Error {
  constructor(code) { super(code); this.code = code; }
}

export function readSyntheticProduct(principal, tenantId, productId, products) {
  if (!principal || typeof principal.id !== 'string') throw new PolicyError('UNAUTHENTICATED');
  if (typeof tenantId !== 'string' || typeof productId !== 'string') throw new PolicyError('INVALID_INPUT');
  const membership = principal.memberships?.find(m => m.tenantId === tenantId);
  if (!membership || !['owner', 'manager', 'viewer'].includes(membership.role)) throw new PolicyError('FORBIDDEN');
  const product = products.find(p => p.tenantId === tenantId && p.id === productId);
  if (!product) throw new PolicyError('NOT_FOUND');
  return { id: product.id, tenantId: product.tenantId, name: product.name };
}
