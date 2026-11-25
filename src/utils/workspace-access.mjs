const PROTECTED_MODES = new Set(['portal', 'store_builder', 'billing', 'admin', 'template_hub']);

export function requiresAuthenticatedWorkspace(mode) {
  return PROTECTED_MODES.has(mode);
}

// The central admin console contains platform-wide controls and is super-admin only.
export function canAccessAdmin(role) {
  return role === 'super_admin';
}

/** Server roles are never promoted; unknown legacy values remain non-admin. */
export function mapServerRole(role) {
  if (role === 'super_admin') return 'super_admin';
  if (role === 'admin') return 'admin';
  if (['staff', 'customer', 'partner', 'store_owner', 'store_staff'].includes(role)) return role;
  if (role === 'support_agent') return 'support_agent';
  if (role === 'compliance_officer') return 'compliance_officer';
  // Unknown and legacy roles never gain elevated privileges in the client.
  return 'merchant';
}

export function normalizeAuthCapabilities(config) {
  return {
    registration: config?.registration === true,
    passwordRecovery: config?.passwordRecovery === true,
    loaded: true
  };
}
