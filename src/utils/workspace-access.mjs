const PROTECTED_MODES = new Set(['portal', 'store_builder', 'billing', 'admin', 'template_hub']);
export function requiresAuthenticatedWorkspace(mode) {
  return PROTECTED_MODES.has(mode);
}
