/**
 * Local-only conditional storage contract.
 *
 * This fixture is deliberately metadata-only. It models provider-side
 * put-if-absent, revision-checked delete, bounded expiry conversion, and
 * tombstones without bytes, URLs, credentials, provider bindings, or network.
 * It is not a production retention or durability guarantee.
 */

const RECORD_FIELDS = new Set([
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
const QUERY_FIELDS = new Set(['storageKey', 'tenantId', 'documentId', 'intentId']);
const OPTION_FIELDS = new Set(['expectedRevision']);
const BYTE_FIELDS = new Set(['bytes', 'body', 'stream', 'arrayBuffer']);
const REFERENCE_FIELDS = new Set([
  'objectKey',
  'url',
  'callbackUrl',
  'metadataUrl',
  'authorization',
]);
const INTERNAL_KEY_RE = /^internal\/[A-Za-z0-9._:-]{1,128}$/;
const IDENTIFIER_RE = /^[A-Za-z0-9._:-]{1,128}$/;

export class StorageCasContractError extends Error {
  constructor(code, status = 400) {
    super(code);
    this.name = 'StorageCasContractError';
    this.code = code;
    this.status = status;
  }
}

function reject(code, status = 400) {
  throw new StorageCasContractError(code, status);
}

function assertObjectFields(input, allowedFields, invalidCode) {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) {
    reject(invalidCode);
  }
  for (const key of Reflect.ownKeys(input)) {
    if (typeof key !== 'string') reject('UNSUPPORTED_FIELD');
    if (BYTE_FIELDS.has(key)) reject('BYTES_NOT_ACCEPTED');
    if (REFERENCE_FIELDS.has(key)) reject('CLIENT_STORAGE_REFERENCE_FORBIDDEN');
    if (!allowedFields.has(key)) reject('UNSUPPORTED_FIELD');
  }
}

function requiredIdentifier(input, field, code) {
  if (typeof input[field] !== 'string' || !IDENTIFIER_RE.test(input[field])) reject(code);
}

function assertRecord(input) {
  assertObjectFields(input, RECORD_FIELDS, 'INVALID_RECORD');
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
    if (typeof input[field] !== 'string' || input[field].length === 0) reject('INVALID_RECORD');
  }
  if (!INTERNAL_KEY_RE.test(input.storageKey)) reject('INVALID_STORAGE_KEY');
  for (const field of ['tenantId', 'intentId', 'idempotencyKey']) {
    requiredIdentifier(input, field, 'INVALID_RECORD');
  }
  if (!/^doc_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.documentId)) {
    reject('INVALID_RECORD');
  }
  if (!Number.isSafeInteger(input.sizeBytes) || input.sizeBytes < 1) reject('INVALID_RECORD');
}

function assertQuery(input) {
  assertObjectFields(input, QUERY_FIELDS, 'INVALID_QUERY');
  for (const field of ['storageKey', 'tenantId', 'documentId', 'intentId']) {
    if (typeof input[field] !== 'string' || input[field].length === 0) reject('INVALID_QUERY');
  }
  if (!INTERNAL_KEY_RE.test(input.storageKey)) reject('INVALID_STORAGE_KEY');
}

function assertOptions(input) {
  assertObjectFields(input, OPTION_FIELDS, 'INVALID_OPTIONS');
  if (input.expectedRevision !== undefined
    && (!Number.isSafeInteger(input.expectedRevision) || input.expectedRevision < 0)) {
    reject('INVALID_REVISION');
  }
}

function bindingKey(record) {
  return `${record.tenantId}\u0000${record.documentId}\u0000${record.intentId}`;
}

function idempotencyKey(record) {
  return `${record.tenantId}\u0000${record.documentId}\u0000${record.idempotencyKey}`;
}

function sameBinding(left, right) {
  return [
    'storageKey',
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

function sameQuery(record, query) {
  return record.storageKey === query.storageKey
    && record.tenantId === query.tenantId
    && record.documentId === query.documentId
    && record.intentId === query.intentId;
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
    status: record.status,
    revision: record.revision,
  });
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

async function injectFailure(failureInjector, operation, phase) {
  if (typeof failureInjector !== 'function') return;
  try {
    if (await failureInjector({ operation, phase })) reject('PROVIDER_FAILURE', 503);
  } catch (error) {
    if (error instanceof StorageCasContractError) throw error;
    reject('PROVIDER_FAILURE', 503);
  }
}

function tombstoneFrom(record, reason, now) {
  return Object.freeze({
    ...record,
    status: 'tombstoned',
    tombstoneReason: reason,
    tombstonedAt: new Date(now).toISOString(),
  });
}

/**
 * Contract semantics:
 * - intent uniqueness is tenant+document scoped;
 * - idempotency uniqueness is tenant+document scoped, so it cannot be
 *   replayed under a different intent;
 * - expiry and delete create tombstones that block reuse for this fixture's
 *   lifetime; no external durability is implied;
 * - put is conditional create (expectedRevision defaults to 0);
 * - delete is conditional on the active revision and is retry-safe after the
 *   tombstone is written.
 */
export function createFakeConditionalStorageProvider({
  now = () => Date.now(),
  failureInjector,
} = {}) {
  if (typeof now !== 'function') throw new TypeError('CLOCK_REQUIRED');
  const active = new Map();
  const tombstones = new Map();
  const withLock = createLockRunner();

  function currentMs() {
    const value = Number(now());
    if (!Number.isFinite(value)) reject('INVALID_CLOCK', 500);
    return value;
  }

  function moveToTombstone(record, reason, nowMs) {
    active.delete(record.storageKey);
    tombstones.set(bindingKey(record), tombstoneFrom(record, reason, nowMs));
    tombstones.set(idempotencyKey(record), tombstoneFrom(record, reason, nowMs));
  }

  async function expireIfNeeded(record, nowMs) {
    if (new Date(record.expiresAt).getTime() <= nowMs) {
      moveToTombstone(record, 'expired', nowMs);
      return true;
    }
    return false;
  }

  return Object.freeze({
    async put(record, options = {}) {
      assertRecord(record);
      assertOptions(options);
      // One fixture-wide critical section keeps storage-key and scoped
      // uniqueness checks atomic even when racing writers use different
      // intents with the same idempotency key.
      return withLock('provider', async () => {
        const expectedRevision = options.expectedRevision ?? 0;
        await injectFailure(failureInjector, 'put', 'beforeCommit');
        let existing = active.get(record.storageKey);
        if (existing && await expireIfNeeded(existing, currentMs())) existing = undefined;
        if (existing) {
          if (!sameBinding(existing, record)) reject('BINDING_CONFLICT', 409);
          if (expectedRevision !== 0) reject('CAS_CONFLICT', 409);
          return Object.freeze({ stored: true, replayed: true, revision: existing.revision });
        }
        for (const candidate of [...active.values()]) {
          if (bindingKey(candidate) === bindingKey(record)
            || idempotencyKey(candidate) === idempotencyKey(record)) {
            if (await expireIfNeeded(candidate, currentMs())) continue;
            reject('UNIQUENESS_CONFLICT', 409);
          }
        }
        if (tombstones.has(bindingKey(record)) || tombstones.has(idempotencyKey(record))) {
          reject('TOMBSTONE_CONFLICT', 409);
        }
        if (expectedRevision !== 0) reject('CAS_CONFLICT', 409);
        const stored = Object.freeze({
          ...record,
          status: 'active',
          revision: 1,
        });
        active.set(record.storageKey, stored);
        await injectFailure(failureInjector, 'put', 'afterCommit');
        return Object.freeze({ stored: true, replayed: false, revision: stored.revision });
      });
    },

    async head(query) {
      assertQuery(query);
      return withLock('provider', async () => {
        const record = active.get(query.storageKey);
        if (!record || !sameQuery(record, query)) return null;
        if (await expireIfNeeded(record, currentMs())) return null;
        return publicMetadata(record);
      });
    },

    async delete(query, options = {}) {
      assertQuery(query);
      assertOptions(options);
      return withLock('provider', async () => {
        const record = active.get(query.storageKey);
        if (!record || !sameQuery(record, query)) {
          const tombstone = tombstones.get(bindingKey(query));
          if (tombstone && tombstone.storageKey === query.storageKey) {
            return Object.freeze({ deleted: false, replayed: true });
          }
          return Object.freeze({ deleted: false, replayed: false });
        }
        const expectedRevision = options.expectedRevision ?? record.revision;
        if (expectedRevision !== record.revision) reject('CAS_CONFLICT', 409);
        if (await expireIfNeeded(record, currentMs())) {
          return Object.freeze({ deleted: false, replayed: false, expired: true });
        }
        await injectFailure(failureInjector, 'delete', 'beforeCommit');
        moveToTombstone(record, 'deleted', currentMs());
        await injectFailure(failureInjector, 'delete', 'afterCommit');
        return Object.freeze({ deleted: true, replayed: false });
      });
    },

    async cleanupExpired() {
      return withLock('provider', async () => {
        const nowMs = currentMs();
        await injectFailure(failureInjector, 'cleanup', 'beforeCommit');
        let expiredCount = 0;
        for (const record of [...active.values()]) {
          if (new Date(record.expiresAt).getTime() <= nowMs) {
            moveToTombstone(record, 'expired', nowMs);
            expiredCount += 1;
          }
        }
        return Object.freeze({ expiredCount });
      });
    },

    // Fixture-only observation. It returns counters and public records only.
    stats() {
      return Object.freeze({ active: active.size, tombstones: tombstones.size / 2 });
    },
  });
}

export function assertConditionalStorageProvider(provider) {
  if (
    provider === null
    || typeof provider !== 'object'
    || typeof provider.put !== 'function'
    || typeof provider.head !== 'function'
    || typeof provider.delete !== 'function'
    || typeof provider.cleanupExpired !== 'function'
  ) {
    reject('INVALID_PROVIDER');
  }
  return provider;
}
