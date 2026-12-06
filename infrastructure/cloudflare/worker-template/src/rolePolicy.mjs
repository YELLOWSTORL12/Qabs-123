// Canonical roles currently permitted by migrations/0001_qabs_core.sql.
// Keep this list aligned with the D1 CHECK constraint; do not add privileged
// roles without an approved schema and authorization decision.
export const SESSION_ROLE_KEYS = Object.freeze([
  'customer',
  'owner',
  'admin',
  'staff',
  'partner',
  'store_owner',
  'store_staff'
]);

export const PRIVILEGED_REVIEWER_ROLES = Object.freeze(['owner', 'admin']);

export function isSessionRoleAllowed(role) {
  return typeof role === 'string' && SESSION_ROLE_KEYS.includes(role);
}

export function canReviewStores(role) {
  return typeof role === 'string' && PRIVILEGED_REVIEWER_ROLES.includes(role);
}
