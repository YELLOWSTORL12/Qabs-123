import {
  AuthorizationError,
  isOperationsPrincipal,
  requirePrincipal,
  requireTenantMembership,
} from '../../packages/permissions/index.mjs';
import {
  isOpaqueDocumentId,
  normalizeDocumentMetadata,
} from '../document-metadata-index.mjs';

export const UPLOAD_INTENT_ALLOWED_CONTENT_TYPES = Object.freeze([
  'application/pdf',
  'image/jpeg',
  'image/png',
]);
export const UPLOAD_INTENT_MAX_BYTES = 10 * 1024 * 1024;
export const UPLOAD_INTENT_TTL_MS = 5 * 60 * 1000;
export const UPLOAD_INTENT_MIN_TTL_MS = UPLOAD_INTENT_TTL_MS;
export const UPLOAD_INTENT_MAX_TTL_MS = 15 * 60 * 1000;

const CONTENT_TYPE_SET = new Set(UPLOAD_INTENT_ALLOWED_CONTENT_TYPES);
const SAFE_IDENTIFIER = /^[A-Za-z0-9._:-]{1,128}$/;
const SAFE_IDEMPOTENCY_KEY = /^[A-Za-z0-9._:-]{8,128}$/;
const SAFE_FILENAME = /^[^\u0000-\u001f\u007f/\\]{1,128}$/u;
const REPLACEABLE_DOCUMENT_STATUSES = new Set(['pending', 'rejected']);

export class UploadIntentError extends Error {
  constructor(code, status) {
    super(code);
    this.name = 'UploadIntentError';
    this.code = code;
    this.status = status;
  }
}

function requiredIdentifier(value, code = 'INVALID_IDENTIFIER') {
  if (typeof value !== 'string' || !SAFE_IDENTIFIER.test(value)) {
    throw new UploadIntentError(code, 400);
  }
  return value;
}

function normalizeUploadRequest(input) {
  if (!input || typeof input !== 'object') throw new UploadIntentError('INVALID_REQUEST', 400);
  const tenantId = requiredIdentifier(input.tenantId, 'INVALID_TENANT');
  const filename = input.filename;
  if (
    typeof filename !== 'string'
    || filename !== filename.trim()
    || filename === '.'
    || filename === '..'
    || !SAFE_FILENAME.test(filename)
  ) {
    throw new UploadIntentError('INVALID_FILENAME', 400);
  }
  const contentType = input.contentType;
  if (typeof contentType !== 'string' || !CONTENT_TYPE_SET.has(contentType)) {
    throw new UploadIntentError('UNSUPPORTED_MEDIA_TYPE', 415);
  }
  if (!Number.isSafeInteger(input.sizeBytes) || input.sizeBytes < 1) {
    throw new UploadIntentError('INVALID_SIZE', 400);
  }
  if (input.sizeBytes > UPLOAD_INTENT_MAX_BYTES) {
    throw new UploadIntentError('PAYLOAD_TOO_LARGE', 413);
  }
  const idempotencyKey = input.idempotencyKey;
  if (typeof idempotencyKey !== 'string' || !SAFE_IDEMPOTENCY_KEY.test(idempotencyKey)) {
    throw new UploadIntentError('INVALID_IDEMPOTENCY_KEY', 400);
  }
  return Object.freeze({ tenantId, filename, contentType, sizeBytes: input.sizeBytes, idempotencyKey });
}

export function authorizeUploadIntentScope(principal, tenantId) {
  requirePrincipal(principal);
  if (typeof tenantId !== 'string' || !SAFE_IDENTIFIER.test(tenantId)) {
    throw new AuthorizationError('FORBIDDEN');
  }
  if (isOperationsPrincipal(principal)) return { tenantId, role: 'operations' };
  const membership = requireTenantMembership(principal, tenantId);
  return { tenantId, role: membership.canonicalRole };
}

function projectUploadIntent(intent) {
  return {
    intentId: intent.intentId,
    documentId: intent.documentId,
    tenantId: intent.tenantId,
    actorId: intent.actorId,
    filename: intent.filename,
    contentType: intent.contentType,
    sizeBytes: intent.sizeBytes,
    idempotencyKey: intent.idempotencyKey,
    nonce: intent.nonce,
    createdAt: intent.createdAt,
    expiresAt: intent.expiresAt,
  };
}

function intentBindingMatches(intent, request, documentId, actorId) {
  return (
    intent.documentId === documentId
    && intent.tenantId === request.tenantId
    && intent.actorId === actorId
    && intent.filename === request.filename
    && intent.contentType === request.contentType
    && intent.sizeBytes === request.sizeBytes
    && intent.idempotencyKey === request.idempotencyKey
  );
}

function validDate(value, code) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) throw new UploadIntentError(code, 500);
  return date;
}

export async function createUploadIntent(input, {
  env,
  loadDocumentMetadata,
  loadExistingIntent,
  createIntentId,
  createNonce,
  now = () => Date.now(),
  ttlMs = UPLOAD_INTENT_TTL_MS,
} = {}) {
  if (typeof loadDocumentMetadata !== 'function') throw new UploadIntentError('LOCAL_DEPENDENCY_REQUIRED', 503);
  if (typeof createIntentId !== 'function' || typeof createNonce !== 'function') {
    throw new UploadIntentError('LOCAL_GENERATOR_REQUIRED', 503);
  }
  const principal = input?.principal;
  requirePrincipal(principal);
  const documentId = input?.documentId;
  if (!isOpaqueDocumentId(documentId)) throw new UploadIntentError('NOT_FOUND', 404);
  const scope = authorizeUploadIntentScope(principal, input?.tenantId);
  const request = normalizeUploadRequest(input);
  const raw = await loadDocumentMetadata(documentId, request.tenantId, env);
  if (!raw) throw new UploadIntentError('NOT_FOUND', 404);
  let metadata;
  try {
    metadata = normalizeDocumentMetadata(raw);
  } catch {
    throw new UploadIntentError('NOT_FOUND', 404);
  }
  if (metadata.documentId !== documentId || metadata.tenantId !== request.tenantId) {
    throw new UploadIntentError('NOT_FOUND', 404);
  }
  if (scope.role === 'member' && metadata.ownerUserId !== principal.id) {
    throw new UploadIntentError('NOT_FOUND', 404);
  }
  if (!REPLACEABLE_DOCUMENT_STATUSES.has(metadata.status)) {
    throw new UploadIntentError('DOCUMENT_STATE_CONFLICT', 409);
  }
  const currentMs = Number(now());
  if (!Number.isFinite(currentMs)) throw new UploadIntentError('INVALID_CLOCK', 500);
  const existing = typeof loadExistingIntent === 'function'
    ? await loadExistingIntent(request.idempotencyKey, request.tenantId, documentId, principal.id, env)
    : null;
  if (existing) {
    if (!intentBindingMatches(existing, request, documentId, principal.id)) {
      throw new UploadIntentError('IDEMPOTENCY_CONFLICT', 409);
    }
    const expiresAt = validDate(existing.expiresAt, 'INVALID_EXISTING_INTENT');
    if (expiresAt.getTime() > currentMs) {
      return { uploadIntent: projectUploadIntent(existing), replayed: true };
    }
  }
  const safeTtlMs = Number(ttlMs);
  if (!Number.isSafeInteger(safeTtlMs) || safeTtlMs < UPLOAD_INTENT_MIN_TTL_MS || safeTtlMs > UPLOAD_INTENT_MAX_TTL_MS) {
    throw new UploadIntentError('INVALID_TTL', 400);
  }
  const intentId = requiredIdentifier(await createIntentId(), 'INVALID_INTENT_ID');
  const nonce = requiredIdentifier(await createNonce(), 'INVALID_NONCE');
  const createdAt = new Date(currentMs).toISOString();
  const expiresAt = new Date(currentMs + safeTtlMs).toISOString();
  return {
    uploadIntent: Object.freeze(projectUploadIntent({
      intentId,
      documentId,
      tenantId: request.tenantId,
      actorId: principal.id,
      filename: request.filename,
      contentType: request.contentType,
      sizeBytes: request.sizeBytes,
      idempotencyKey: request.idempotencyKey,
      nonce,
      createdAt,
      expiresAt,
    })),
    replayed: false,
  };
}