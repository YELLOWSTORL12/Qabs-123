/* REVIEW-ONLY SOURCE EVIDENCE
 * Origin: YELLOWSTORL12/QABS-UNIFIED
 * Branch: audit/restored-commerce-isolation-tests
 * Path: experiments/tenant-isolation/policy.mjs
 * Captured: 2026-11-20
 * This is a synthetic policy experiment, NOT application authorization code.
 * It does not authenticate users or enforce tenant boundaries in QABS runtime.
 * Do not import into production or treat it as a security certification.
 */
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
