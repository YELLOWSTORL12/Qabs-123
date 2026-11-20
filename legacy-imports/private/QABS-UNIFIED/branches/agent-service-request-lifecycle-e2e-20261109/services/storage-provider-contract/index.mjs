/**
 * Local-only provider-neutral storage contract.
 *
 * This boundary is metadata-only: it deliberately accepts no bytes, object keys,
 * URLs, authorization material, callbacks, network clients, or provider bindings.
 * A real adapter must be introduced separately behind this contract.
 */

const PROVIDER_RECORD_FIELDS = new Set([
  'storageKey',
  'tenantId',
  'documentId',
  'intentId',
  'idempotencyKey',
  'contentType',
  'sizeBytes',
  'createdAt',
  'expiresAt',
]);

const PROVIDER_QUERY_FIELDS = new Set([
  'storageKey',
  'tenantId',
  'documentId',
  'intentId',
]);

const BYTE_FIELDS = new Set(['bytes', 'body', 'stream', 'arrayBuffer']);
const STORAGE_REFERENCE_FIELDS = new Set([
  'objectKey',
  'url',
  'callbackUrl',
  'metadataUrl',
  'authorization',
]);
const INTERNAL_KEY_RE = /^internal\/[A-Za-z0-9._:-]{1,128}$/;

export class StorageProviderContractError extends Error {
  constructor(code, status = 400) {
    super(code);
    this.name = 'StorageProviderContractError';
    this.code = code;
    this.status = status;
  }
}

function reject(code, status = 400) {
  throw new StorageProviderContractError(code, status);
}

function assertObjectFields(input, allowedFields, invalidCode) {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) {
    reject(invalidCode);
  }

  for (const key of Reflect.ownKeys(input)) {
    if (typeof key !== 'string') reject('UNSUPPORTED_FIELD');
    if (BYTE_FIELDS.has(key)) reject('BYTES_NOT_ACCEPTED');
    if (STORAGE_REFERENCE_FIELDS.has(key)) reject('CLIENT_STORAGE_REFERENCE_FORBIDDEN');
    if (!allowedFields.has(key)) reject('UNSUPPORTED_FIELD');
  }
}

function requireString(input, field, code) {
  if (typeof input[field] !== 'string' || input[field].length === 0) reject(code);
}

function assertRecord(input) {
  assertObjectFields(input, PROVIDER_RECORD_FIELDS, 'INVALID_RECORD');
  for (const field of [
    'storageKey',
    'tenantId',
    'documentId',
    'intentId',
    'idempotencyKey',
    'contentType',
    'createdAt',
    'expiresAt',
  ]) {
    requireString(input, field, 'INVALID_RECORD');
  }
  if (!INTERNAL_KEY_RE.test(input.storageKey)) reject('INVALID_STORAGE_KEY');
  if (!Number.isSafeInteger(input.sizeBytes) || input.sizeBytes < 1) reject('INVALID_RECORD');
}

function assertQuery(input) {
  assertObjectFields(input, PROVIDER_QUERY_FIELDS, 'INVALID_QUERY');
  for (const field of ['storageKey', 'tenantId', 'documentId', 'intentId']) {
    requireString(input, field, 'INVALID_QUERY');
  }
  if (!INTERNAL_KEY_RE.test(input.storageKey)) reject('INVALID_STORAGE_KEY');
}

function sameBinding(left, right) {
  return [
    'tenantId',
    'documentId',
    'intentId',
    'idempotencyKey',
    'contentType',
    'sizeBytes',
    'createdAt',
    'expiresAt',
  ].every((field) => left[field] === right[field]);
}

function publicMetadata(record) {
  return Object.freeze({
    tenantId: record.tenantId,
    documentId: record.documentId,
    intentId: record.intentId,
    contentType: record.contentType,
    sizeBytes: record.sizeBytes,
    createdAt: record.createdAt,
    expiresAt: record.expiresAt,
  });
}

async function providerFailure(failureInjector, operation) {
  if (typeof failureInjector !== 'function') return;
  try {
    const failed = await failureInjector(operation);
    if (failed === true) reject('PROVIDER_FAILURE', 503);
  } catch (error) {
    if (error instanceof StorageProviderContractError) throw error;
    reject('PROVIDER_FAILURE', 503);
  }
}

export function createFakeStorageProvider({ failureInjector } = {}) {
  const records = new Map();

  const provider = {
    async put(record) {
      assertRecord(record);
      await providerFailure(failureInjector, 'put');
      const existing = records.get(record.storageKey);
      if (existing) {
        if (!sameBinding(existing, record)) reject('BINDING_CONFLICT', 409);
        return Object.freeze({ stored: true, replayed: true });
      }
      records.set(record.storageKey, Object.freeze({ ...record }));
      return Object.freeze({ stored: true, replayed: false });
    },

    async head(query) {
      assertQuery(query);
      await providerFailure(failureInjector, 'head');
      const record = records.get(query.storageKey);
      if (!record) return null;
      if (
        record.tenantId !== query.tenantId ||
        record.documentId !== query.documentId ||
        record.intentId !== query.intentId
      ) return null;
      return publicMetadata(record);
    },

    async delete(query) {
      assertQuery(query);
      await providerFailure(failureInjector, 'delete');
      const record = records.get(query.storageKey);
      if (!record) return Object.freeze({ deleted: false });
      if (
        record.tenantId !== query.tenantId ||
        record.documentId !== query.documentId ||
        record.intentId !== query.intentId
      ) return Object.freeze({ deleted: false });
      records.delete(query.storageKey);
      return Object.freeze({ deleted: true });
    },

    inspect() {
      return Object.freeze([...records.values()].map(publicMetadata));
    },
  };

  return Object.freeze(provider);
}

export function assertStorageProviderContract(provider) {
  if (
    provider === null ||
    typeof provider !== 'object' ||
    typeof provider.put !== 'function' ||
    typeof provider.head !== 'function' ||
    typeof provider.delete !== 'function'
  ) reject('INVALID_PROVIDER');
  return provider;
}
