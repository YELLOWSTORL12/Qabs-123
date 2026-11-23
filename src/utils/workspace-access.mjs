const PROTECTED_MODES = new Set(['portal', 'store_builder', 'billing', 'admin', 'template_hub']);

export function requiresAuthenticatedWorkspace(mode) {
  return PROTECTED_MODES.has(mode);
}

/** @returns {'super_admin' | 'support_agent' | 'compliance_officer' | 'merchant'} */
export function mapServerRole(role) {
  if (role === 'super_admin') return 'super_admin';
  if (role === 'support_agent') return 'support_agent';
  if (role === 'compliance_officer') return 'compliance_officer';
  // Legacy "admin" is deliberately not promoted to super_admin in the client.
  return 'merchant';
}

export function normalizeAuthCapabilities(config) {
  return {
    registration: config?.registration === true,
    passwordRecovery: config?.passwordRecovery === true,
    loaded: true
  };
}
