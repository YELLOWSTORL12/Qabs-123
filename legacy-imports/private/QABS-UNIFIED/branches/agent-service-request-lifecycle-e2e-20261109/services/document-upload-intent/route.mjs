import { AuthorizationError } from '../../packages/permissions/index.mjs';
import { UploadIntentError, createUploadIntent } from './index.mjs';

function documentIdFromPath(pathname) {
  const parts = pathname.split('/').filter(Boolean);
  if (parts.length !== 4 || parts[0] !== 'api' || parts[1] !== 'documents' || parts[3] !== 'upload-intents') return null;
  try {
    return decodeURIComponent(parts[2]);
  } catch {
    return null;
  }
}

export async function documentUploadIntentRoute(request, env, deps = {}) {
  const documentId = documentIdFromPath(new URL(request.url).pathname);
  if (documentId === null) return null;
  if (request.method !== 'POST') return deps.json({ error: 'METHOD_NOT_ALLOWED' }, 405);
  if (typeof deps.json !== 'function' || typeof deps.loadPrincipal !== 'function' || typeof deps.loadDocumentMetadata !== 'function') {
    return deps.json?.({ error: 'LOCAL_DEPENDENCY_REQUIRED' }, 503);
  }
  const principal = await deps.loadPrincipal(request, env);
  if (!principal) return deps.json({ error: 'UNAUTHENTICATED' }, 401);
  let body;
  try {
    body = await request.json();
  } catch {
    return deps.json({ error: 'INVALID_REQUEST' }, 400);
  }
  try {
    const result = await createUploadIntent(
      { ...body, documentId, principal },
      {
        env,
        loadDocumentMetadata: deps.loadDocumentMetadata,
        loadExistingIntent: deps.loadExistingIntent,
        createIntentId: deps.createIntentId,
        createNonce: deps.createNonce,
        now: deps.now,
        ttlMs: deps.ttlMs,
      },
    );
    return deps.json(result, result.replayed ? 200 : 201);
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return deps.json({ error: error.code === 'UNAUTHENTICATED' ? 'UNAUTHENTICATED' : 'FORBIDDEN' }, error.code === 'UNAUTHENTICATED' ? 401 : 403);
    }
    if (error instanceof UploadIntentError) {
      const publicErrors = new Set([
        'NOT_FOUND',
        'DOCUMENT_STATE_CONFLICT',
        'IDEMPOTENCY_CONFLICT',
        'PAYLOAD_TOO_LARGE',
        'UNSUPPORTED_MEDIA_TYPE',
        'INVALID_FILENAME',
        'INVALID_SIZE',
        'INVALID_IDEMPOTENCY_KEY',
        'INVALID_REQUEST',
        'INVALID_TTL',
      ]);
      return deps.json({ error: publicErrors.has(error.code) ? error.code : 'LOCAL_DEPENDENCY_REQUIRED' }, error.status);
    }
    throw error;
  }
}