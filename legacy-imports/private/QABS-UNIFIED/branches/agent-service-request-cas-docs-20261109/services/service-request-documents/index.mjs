import { AuthorizationError, isOperationsPrincipal, requirePrincipal, requireTenantMembership } from '../../packages/permissions/index.mjs';
import { isOpaqueDocumentId, normalizeDocumentMetadata } from '../document-metadata-index.mjs';

const SAFE_IDENTIFIER = /^[A-Za-z0-9._:-]{1,128}$/;

export class ServiceRequestDocumentError extends Error {
  constructor(code, status = 409) { super(code); this.name = 'ServiceRequestDocumentError'; this.code = code; this.status = status; }
}

function strictObject(value, keys, code) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some((key) => !keys.has(key))) throw new ServiceRequestDocumentError(code, 400);
  return value;
}

export function linkDocumentToServiceRequest({ principal, serviceRequest, document, uploadIntent, now = Date.now() } = {}) {
  requirePrincipal(principal);
  strictObject(serviceRequest, new Set(['id', 'tenantId', 'requesterId', 'status']), 'INVALID_REQUEST');
  strictObject(document, new Set(['documentId', 'tenantId', 'ownerUserId', 'status', 'contentType', 'sizeBytes', 'createdAt', 'updatedAt']), 'INVALID_DOCUMENT');
  strictObject(uploadIntent, new Set(['intentId', 'documentId', 'tenantId', 'actorId', 'expiresAt']), 'INVALID_INTENT');
  if (!SAFE_IDENTIFIER.test(serviceRequest.id) || !SAFE_IDENTIFIER.test(serviceRequest.tenantId) || !SAFE_IDENTIFIER.test(serviceRequest.requesterId)) throw new ServiceRequestDocumentError('INVALID_REQUEST', 400);
  if (!isOpaqueDocumentId(document.documentId)) throw new ServiceRequestDocumentError('NOT_FOUND', 404);
  let metadata;
  try { metadata = normalizeDocumentMetadata(document); } catch { throw new ServiceRequestDocumentError('NOT_FOUND', 404); }
  if (metadata.tenantId !== serviceRequest.tenantId || metadata.ownerUserId !== serviceRequest.requesterId) throw new ServiceRequestDocumentError('NOT_FOUND', 404);
  if (uploadIntent.documentId !== metadata.documentId || uploadIntent.tenantId !== serviceRequest.tenantId) throw new ServiceRequestDocumentError('NOT_FOUND', 404);
  if (new Date(uploadIntent.expiresAt).getTime() <= Number(now)) throw new ServiceRequestDocumentError('INTENT_EXPIRED', 409);
  if (isOperationsPrincipal(principal)) {
    if (!SAFE_IDENTIFIER.test(uploadIntent.actorId)) throw new ServiceRequestDocumentError('INVALID_INTENT', 400);
  } else {
    try { requireTenantMembership(principal, serviceRequest.tenantId); } catch (error) {
      if (error instanceof AuthorizationError) throw new ServiceRequestDocumentError('FORBIDDEN', 403);
      throw error;
    }
    if (principal.id !== serviceRequest.requesterId && principal.id !== metadata.ownerUserId) throw new ServiceRequestDocumentError('FORBIDDEN', 403);
  }
  if (['closed', 'rejected'].includes(serviceRequest.status)) throw new ServiceRequestDocumentError('REQUEST_STATE_CONFLICT', 409);
  return Object.freeze({
    serviceRequestId: serviceRequest.id,
    tenantId: serviceRequest.tenantId,
    documentId: metadata.documentId,
    intentId: uploadIntent.intentId,
    documentStatus: metadata.status,
    intentExpiresAt: uploadIntent.expiresAt,
  });
}
