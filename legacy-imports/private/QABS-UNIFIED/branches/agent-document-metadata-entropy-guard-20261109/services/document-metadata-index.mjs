import {
  AuthorizationError,
  isOperationsPrincipal,
  requirePrincipal,
  requireTenantMembership,
} from '../packages/permissions/index.mjs';

export const DOCUMENT_METADATA_STATUSES = Object.freeze(['pending', 'approved', 'rejected']);
const STATUS_SET = new Set(DOCUMENT_METADATA_STATUSES);
const OPAQUE_DOCUMENT_ID = /^doc_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SAFE_IDENTIFIER = /^[A-Za-z0-9._:-]{1,128}$/;

export function isOpaqueDocumentId(value) {
  if (typeof value !== 'string' || !OPAQUE_DOCUMENT_ID.test(value)) return false;
  const hex = value.slice(4).replaceAll('-', '').toLowerCase();
  return new Set(hex).size >= 4;
}

function requiredIdentifier(value, code) {
  if (typeof value !== 'string' || !SAFE_IDENTIFIER.test(value)) throw new TypeError(code);
  return value;
}

export function normalizeDocumentMetadata(input) {
  if (!input || typeof input !== 'object') throw new TypeError('INVALID_DOCUMENT_METADATA');
  const documentId = input.documentId;
  if (!isOpaqueDocumentId(documentId)) throw new TypeError('INVALID_DOCUMENT_ID');
  const tenantId = requiredIdentifier(input.tenantId, 'INVALID_DOCUMENT_TENANT');
  const ownerUserId = requiredIdentifier(input.ownerUserId, 'INVALID_DOCUMENT_OWNER');
  if (!STATUS_SET.has(input.status)) throw new TypeError('INVALID_DOCUMENT_STATUS');
  if (typeof input.contentType !== 'string' || input.contentType.length < 1 || input.contentType.length > 120) throw new TypeError('INVALID_DOCUMENT_CONTENT_TYPE');
  if (!Number.isSafeInteger(input.sizeBytes) || input.sizeBytes < 0 || input.sizeBytes > 1_000_000_000) throw new TypeError('INVALID_DOCUMENT_SIZE');
  if (typeof input.createdAt !== 'string' || !input.createdAt || typeof input.updatedAt !== 'string' || !input.updatedAt) throw new TypeError('INVALID_DOCUMENT_TIME');
  return Object.freeze({
    documentId,
    tenantId,
    ownerUserId,
    status: input.status,
    contentType: input.contentType,
    sizeBytes: input.sizeBytes,
    createdAt: input.createdAt,
    updatedAt: input.updatedAt,
  });
}

export function authorizeDocumentMetadataScope(principal, tenantId) {
  requirePrincipal(principal);
  if (typeof tenantId !== 'string' || !SAFE_IDENTIFIER.test(tenantId)) throw new AuthorizationError('FORBIDDEN');
  if (isOperationsPrincipal(principal)) return { tenantId, role: 'operations' };
  const membership = requireTenantMembership(principal, tenantId);
  return { tenantId, role: membership.canonicalRole };
}

export function canViewDocumentMetadata(principal, metadata) {
  const scope = authorizeDocumentMetadataScope(principal, metadata.tenantId);
  if (scope.role === 'member' && metadata.ownerUserId !== principal.id) return false;
  return true;
}

export function projectDocumentMetadata(metadata) {
  return {
    documentId: metadata.documentId,
    tenantId: metadata.tenantId,
    status: metadata.status,
    contentType: metadata.contentType,
    sizeBytes: metadata.sizeBytes,
    createdAt: metadata.createdAt,
    updatedAt: metadata.updatedAt,
  };
}
