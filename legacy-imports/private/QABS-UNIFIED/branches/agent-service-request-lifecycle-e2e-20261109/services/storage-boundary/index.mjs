import { isOpaqueDocumentId } from '../document-metadata-index.mjs';

export const STORAGE_MAX_BYTES = 10 * 1024 * 1024;
export const STORAGE_MIN_TTL_MS = 5 * 60 * 1000;
export const STORAGE_DEFAULT_TTL_MS = STORAGE_MIN_TTL_MS;
export const STORAGE_MAX_TTL_MS = 15 * 60 * 1000;

const SAFE_IDENTIFIER = /^[A-Za-z0-9._:-]{1,128}$/;
const ALLOWED_CONTENT_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
]);
const RESERVATION_FIELDS = new Set([
  'tenantId',
  'documentId',
  'intentId',
  'idempotencyKey',
  'contentType',
  'sizeBytes',
  'createdAt',
  'expiresAt',
]);
const CLAIM_FIELDS = new Set(['tenantId', 'documentId', 'intentId']);
const BYTE_FIELDS = new Set(['bytes', 'body', 'stream', 'arrayBuffer']);
const STORAGE_REFERENCE_FIELDS = new Set(['storageKey', 'objectKey', 'url']);
const INTERNAL_STORAGE_KEY = /^internal\/[A-Za-z0-9._:-]{1,128}$/;

export class StorageBoundaryError extends Error {
  constructor(code, status = 400) {
    super(code);
    this.name = 'StorageBoundaryError';
    this.code = code;
    this.status = status;
  }
}

function requiredIdentifier(value, code) {
  if (typeof value !== 'string' || !SAFE_IDENTIFIER.test(value)) {
    throw new StorageBoundaryError(code, 400);
  }
  return value;
}

function assertAllowedFields(input, allowedFields, invalidCode) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new StorageBoundaryError(invalidCode, 400);
  }
  for (const field of Reflect.ownKeys(input)) {
    if (typeof field !== 'string' || !allowedFields.has(field)) {
      throw new StorageBoundaryError('UNSUPPORTED_FIELD', 400);
    }
  }
}

function failIfClientSuppliedTransport(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new StorageBoundaryError('INVALID_RESERVATION', 400);
  }
  for (const field of Reflect.ownKeys(input)) {
    if (BYTE_FIELDS.has(field)) {
      throw new StorageBoundaryError('BYTES_NOT_ACCEPTED', 400);
    }
    if (STORAGE_REFERENCE_FIELDS.has(field)) {
      throw new StorageBoundaryError('CLIENT_STORAGE_REFERENCE_FORBIDDEN', 400);
    }
    if (typeof field !== 'string' || !RESERVATION_FIELDS.has(field)) {
      throw new StorageBoundaryError('UNSUPPORTED_FIELD', 400);
    }
  }
}

function failIfUnsupportedClaimFields(input) {
  assertAllowedFields(input, CLAIM_FIELDS, 'INVALID_CLAIM');
}

function parseTime(value, code) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) throw new StorageBoundaryError(code, 400);
  return date;
}

function normalizeReservation(input, nowMs) {
  if (!input || typeof input !== 'object') throw new StorageBoundaryError('INVALID_RESERVATION', 400);
  failIfClientSuppliedTransport(input);

  const tenantId = requiredIdentifier(input.tenantId, 'INVALID_TENANT');
  const documentId = input.documentId;
  if (!isOpaqueDocumentId(documentId)) throw new StorageBoundaryError('INVALID_DOCUMENT_ID', 400);
  const intentId = requiredIdentifier(input.intentId, 'INVALID_INTENT_ID');
  const idempotencyKey = requiredIdentifier(input.idempotencyKey, 'INVALID_IDEMPOTENCY_KEY');

  if (!ALLOWED_CONTENT_TYPES.has(input.contentType)) {
    throw new StorageBoundaryError('UNSUPPORTED_MEDIA_TYPE', 415);
  }
  if (!Number.isSafeInteger(input.sizeBytes) || input.sizeBytes < 1) {
    throw new StorageBoundaryError('INVALID_SIZE', 400);
  }
  if (input.sizeBytes > STORAGE_MAX_BYTES) {
    throw new StorageBoundaryError('PAYLOAD_TOO_LARGE', 413);
  }

  const createdAt = parseTime(input.createdAt, 'INVALID_CREATED_AT');
  const expiresAt = parseTime(input.expiresAt, 'INVALID_EXPIRES_AT');
  const ttlMs = expiresAt.getTime() - createdAt.getTime();
  if (
    !Number.isSafeInteger(ttlMs)
    || ttlMs < STORAGE_MIN_TTL_MS
    || ttlMs > STORAGE_MAX_TTL_MS
  ) {
    throw new StorageBoundaryError('INVALID_TTL', 400);
  }
  if (expiresAt.getTime() <= nowMs) {
    throw new StorageBoundaryError('INTENT_EXPIRED', 409);
  }

  return Object.freeze({
    tenantId,
    documentId,
    intentId,
    idempotencyKey,
    contentType: input.contentType,
    sizeBytes: input.sizeBytes,
    createdAt: createdAt.toISOString(),
    expiresAt: expiresAt.toISOString(),
  });
}

function sameBinding(left, right) {
  return left.tenantId === right.tenantId
    && left.documentId === right.documentId
    && left.intentId === right.intentId
    && left.idempotencyKey === right.idempotencyKey
    && left.contentType === right.contentType
    && left.sizeBytes === right.sizeBytes
    && left.createdAt === right.createdAt
    && left.expiresAt === right.expiresAt;
}

function publicReservation(record) {
  return Object.freeze({
    tenantId: record.tenantId,
    documentId: record.documentId,
    intentId: record.intentId,
    contentType: record.contentType,
    sizeBytes: record.sizeBytes,
    createdAt: record.createdAt,
    expiresAt: record.expiresAt,
    status: record.status,
  });
}

function providerFailure(failureInjector, operation, input) {
  if (typeof failureInjector !== 'function') return;
  try {
    const result = failureInjector(operation, input);
    if (result) throw new StorageBoundaryError('PROVIDER_FAILURE', 503);
  } catch (error) {
    if (error instanceof StorageBoundaryError) throw error;
    throw new StorageBoundaryError('PROVIDER_FAILURE', 503);
  }
}

function createLockRunner() {
  const locks = new Map();
  return async function withLock(lockKey, work) {
    const previous = locks.get(lockKey) || Promise.resolve();
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    const current = previous.then(() => gate);
    locks.set(lockKey, current);
    await previous;
    try {
      return await work();
    } finally {
      release();
      if (locks.get(lockKey) === current) locks.delete(lockKey);
    }
  };
}

function defaultKeyFactory() {
  if (typeof globalThis.crypto?.randomUUID !== 'function') {
    throw new StorageBoundaryError('INTERNAL_KEY_GENERATION_FAILED', 503);
  }
  return `internal/${globalThis.crypto.randomUUID()}`;
}

/**
 * Provider-neutral storage boundary. It accepts metadata only: no bytes, URLs,
 * authorization, credentials, or provider bindings. The returned reservation
 * deliberately omits the server-created storage key.
 */
export function createInMemoryStorageAdapter({
  keyFactory = defaultKeyFactory,
  now = () => Date.now(),
  failureInjector,
} = {}) {
  if (typeof keyFactory !== 'function') throw new TypeError('KEY_FACTORY_REQUIRED');
  if (typeof now !== 'function') throw new TypeError('CLOCK_REQUIRED');

  const records = new Map();
  const withLock = createLockRunner();

  function currentMs() {
    const value = Number(now());
    if (!Number.isFinite(value)) throw new StorageBoundaryError('INVALID_CLOCK', 500);
    return value;
  }

  return Object.freeze({
    async reserve(input) {
      failIfClientSuppliedTransport(input);
      return withLock(`intent:${input.intentId ?? ''}`, async () => {
        const normalized = normalizeReservation(input, currentMs());
        providerFailure(failureInjector, 'reserve', normalized);
        const existing = records.get(normalized.intentId);
        if (existing) {
          if (!sameBinding(existing, normalized)) {
            throw new StorageBoundaryError('IDEMPOTENCY_CONFLICT', 409);
          }
          if (new Date(existing.expiresAt).getTime() <= currentMs()) {
            records.delete(normalized.intentId);
          } else {
            return { reservation: publicReservation(existing), replayed: true };
          }
        }
        let storageKey;
        try {
          storageKey = await keyFactory(normalized);
        } catch (error) {
          if (error instanceof StorageBoundaryError) throw error;
          throw new StorageBoundaryError('INTERNAL_KEY_GENERATION_FAILED', 503);
        }
        if (typeof storageKey !== 'string' || !INTERNAL_STORAGE_KEY.test(storageKey)) {
          throw new StorageBoundaryError('INTERNAL_KEY_GENERATION_FAILED', 503);
        }
        const record = {
          ...normalized,
          storageKey,
          status: 'reserved',
        };
        records.set(normalized.intentId, record);
        return { reservation: publicReservation(record), replayed: false };
      });
    },

    async claim(input) {
      failIfUnsupportedClaimFields(input);
      return withLock(`intent:${input.intentId ?? ''}`, async () => {
        const { tenantId, documentId, intentId } = input;
        const safeTenantId = requiredIdentifier(tenantId, 'INVALID_TENANT');
        if (!isOpaqueDocumentId(documentId)) throw new StorageBoundaryError('INVALID_DOCUMENT_ID', 400);
        const safeIntentId = requiredIdentifier(intentId, 'INVALID_INTENT_ID');
        providerFailure(failureInjector, 'claim', { tenantId: safeTenantId, documentId, intentId: safeIntentId });
        const record = records.get(safeIntentId);
        if (!record || record.tenantId !== safeTenantId || record.documentId !== documentId) {
          throw new StorageBoundaryError('NOT_FOUND', 404);
        }
        if (new Date(record.expiresAt).getTime() <= currentMs()) {
          throw new StorageBoundaryError('INTENT_EXPIRED', 409);
        }
        if (record.status !== 'reserved') {
          throw new StorageBoundaryError('RACE_CONFLICT', 409);
        }
        record.status = 'claimed';
        return { reservation: publicReservation(record) };
      });
    },

    async cleanupOrphans() {
      return withLock('cleanup', async () => {
        const current = currentMs();
        providerFailure(failureInjector, 'cleanup', { now: current });
        let deletedCount = 0;
        for (const [intentId, record] of records.entries()) {
          if (new Date(record.expiresAt).getTime() <= current) {
            records.delete(intentId);
            deletedCount += 1;
          }
        }
        return { deletedCount };
      });
    },

    // Test-only observation: exposes counts and public metadata, never storage keys.
    async inspect() {
      return [...records.values()].map(publicReservation);
    },
  });
}
