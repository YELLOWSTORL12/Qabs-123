export function workspaceAccess(authState) {
  if (authState === 'authenticated') return 'allow';
  if (authState === 'checking') return 'checking';
  if (authState === 'guest') return 'login';
  return 'unavailable';
}
export function normalizedWorkspaceHash(hash) {
  if (hash === '#/stores') return '#/workspace/stores';
  if (hash === '#/stores/new') return '#/workspace/create-store';
  return hash;
}
