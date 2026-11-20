import { AuthorizationError, requirePrincipal } from '../../packages/permissions/index.mjs';
import {
  authorizeDocumentMetadataScope,
  canViewDocumentMetadata,
  isOpaqueDocumentId,
  normalizeDocumentMetadata,
  projectDocumentMetadata,
} from '../document-metadata-index.mjs';

function documentIdFromPath(pathname) {
  const parts = pathname.split('/').filter(Boolean);
  if (parts.length !== 4 || parts[0] !== 'api' || parts[1] !== 'documents' || parts[3] !== 'metadata') return null;
  try {
    return decodeURIComponent(parts[2]);
  } catch {
    return null;
  }
}

export async function documentMetadataRoute(request, env, { json, loadPrincipal, loadDocumentMetadata } = {}) {
  const documentId = documentIdFromPath(new URL(request.url).pathname);
  if (documentId === null) return null;
  if (request.method !== 'GET') return json({ error: 'METHOD_NOT_ALLOWED' }, 405);
  if (typeof loadPrincipal !== 'function' || typeof loadDocumentMetadata !== 'function') {
    return json({ error: 'LOCAL_DEPENDENCY_REQUIRED' }, 503);
  }
  const principal = await loadPrincipal(request, env);
  if (!principal) return json({ error: 'UNAUTHENTICATED' }, 401);
  if (!isOpaqueDocumentId(documentId)) return json({ error: 'NOT_FOUND' }, 404);
  const tenantId = new URL(request.url).searchParams.get('tenantId');
  try {
    authorizeDocumentMetadataScope(principal, tenantId);
  } catch (error) {
    if (error instanceof AuthorizationError) return json({ error: 'FORBIDDEN' }, 403);
    throw error;
  }
  const raw = await loadDocumentMetadata(documentId, tenantId, env);
  if (!raw) return json({ error: 'NOT_FOUND' }, 404);
  let metadata;
  try {
    metadata = normalizeDocumentMetadata(raw);
  } catch (error) {
    if (error instanceof TypeError) return json({ error: 'NOT_FOUND' }, 404);
    throw error;
  }
  if (metadata.documentId !== documentId || metadata.tenantId !== tenantId) return json({ error: 'NOT_FOUND' }, 404);
  if (!canViewDocumentMetadata(principal, metadata)) return json({ error: 'NOT_FOUND' }, 404);
  return json({ document: projectDocumentMetadata(metadata) });
}
