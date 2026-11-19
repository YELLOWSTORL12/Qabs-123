export const GLOBAL_ROLES = [
  'customer',
  'merchant',
  'partner',
  'staff',
  'support_agent',
  'compliance_officer',
  'admin',
  'super_admin'
] as const;

export type GlobalRole = (typeof GLOBAL_ROLES)[number];
export type AdminRole = 'admin' | 'super_admin';

const ADMIN_ROLES: readonly string[] = ['admin', 'super_admin'];
const STAFF_ROLES: readonly string[] = [
  'staff',
  'admin',
  'super_admin',
  'support_agent',
  'compliance_officer'
];
const PREVIEW_ROLES: readonly string[] = ['customer', 'merchant'];

/** UI helper only. The server must independently enforce every permission. */
export function isAdminRole(role: unknown): role is AdminRole {
  return typeof role === 'string' && ADMIN_ROLES.includes(role);
}

/** UI/helper classification only; not a substitute for server authorization. */
export function isStaffRole(role: unknown): role is Exclude<GlobalRole, 'customer' | 'merchant' | 'partner'> {
  return typeof role === 'string' && STAFF_ROLES.includes(role);
}

/** Only non-privileged preview personas may be switched locally. */
export function isPreviewRole(role: unknown): role is 'customer' | 'merchant' {
  return typeof role === 'string' && PREVIEW_ROLES.includes(role);
}
