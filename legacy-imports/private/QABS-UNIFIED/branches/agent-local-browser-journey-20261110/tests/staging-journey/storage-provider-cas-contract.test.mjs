import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assertConditionalStorageProvider,
  createFakeConditionalStorageProvider,
  StorageCasContractError,
} from '../../services/storage-provider-cas-contract/index.mjs';

const NOW = Date.parse('2026-11-09T18:00:00.000Z');
const RECORD = {
  storageKey: 'internal/cas-record-001',
  tenantId: 'tenant-a',
  documentId: 'doc_123e4567-e89b-42d3-a456-426614174000',
  intentId: 'intent-cas-001',
  idempotencyKey: 'idem-cas-001',
  contentType: 'application/pdf',
  sizeBytes: 1024,
  createdAt: '2026-11-09T18:00:00.000Z',
  expiresAt: '2026-11-09T18:05:00.000Z',
};
const QUERY = {
  storageKey: RECORD.storageKey,
  tenantId: RECORD.tenantId,
  documentId: RECORD.documentId,
  intentId: RECORD.intentId,
};

function provider(options = {}) {
  return createFakeConditionalStorageProvider({ now: () => NOW, ...options });
}

async function expectCode(promise, code) {
  await assert.rejects(promise, (error) => {
    assert.ok(error instanceof StorageCasContractError);
    assert.equal(error.code, code);
    assert.equal(error.message, code);
    return true;
  });
}

test('conditional fake provider has the narrow local contract and hides internal metadata', async () => {
  const fake = provider();
  assert.equal(assertConditionalStorageProvider(fake), fake);
  assert.deepEqual(await fake.put(RECORD), { stored: true, replayed: false, revision: 1 });
  assert.deepEqual(await fake.head(QUERY), {
    tenantId: RECORD.tenantId,
    documentId: RECORD.documentId,
    intentId: RECORD.intentId,
    contentType: RECORD.contentType,
    sizeBytes: RECORD.sizeBytes,
    createdAt: RECORD.createdAt,
    expiresAt: RECORD.expiresAt,
    status: 'active',
    revision: 1,
  });
  const body = JSON.stringify(await fake.head(QUERY));
  for (const secret of ['internal/', RECORD.idempotencyKey, 'objectKey', 'https://']) {
    assert.equal(body.includes(secret), false);
  }
});

test('put replay is safe while intent and idempotency uniqueness block alternate bindings', async () => {
  const fake = provider();
  assert.deepEqual(await fake.put(RECORD), { stored: true, replayed: false, revision: 1 });
  assert.deepEqual(await fake.put(RECORD), { stored: true, replayed: true, revision: 1 });
  await expectCode(fake.put({ ...RECORD, storageKey: 'internal/other-key' }), 'UNIQUENESS_CONFLICT');
  await expectCode(fake.put({ ...RECORD, intentId: 'intent-cas-002', storageKey: 'internal/other-intent' }), 'UNIQUENESS_CONFLICT');
  await expectCode(fake.put({ ...RECORD, idempotencyKey: 'idem-cas-002', storageKey: 'internal/other-idem' }), 'UNIQUENESS_CONFLICT');
});

test('scoped idempotency is isolated by tenant and document but atomic across racing intents', async () => {
  const fake = provider();
  const secondTenant = {
    ...RECORD,
    tenantId: 'tenant-b',
    documentId: 'doc_123e4567-e89b-42d3-a456-426614174001',
    intentId: 'intent-cas-other-tenant',
    storageKey: 'internal/tenant-b-record',
  };
  assert.deepEqual(await fake.put(secondTenant), { stored: true, replayed: false, revision: 1 });

  const racedA = { ...RECORD, intentId: 'intent-race-a', storageKey: 'internal/race-a' };
  const racedB = { ...RECORD, intentId: 'intent-race-b', storageKey: 'internal/race-b' };
  const outcomes = await Promise.allSettled([fake.put(racedA), fake.put(racedB)]);
  assert.equal(outcomes.filter((outcome) => outcome.status === 'fulfilled').length, 1);
  assert.equal(outcomes.filter((outcome) => outcome.status === 'rejected' && outcome.reason.code === 'UNIQUENESS_CONFLICT').length, 1);
});

test('delete is revision-conditional, tombstoned, and retry-safe', async () => {
  const fake = provider();
  await fake.put(RECORD);
  await expectCode(fake.delete(QUERY, { expectedRevision: 2 }), 'CAS_CONFLICT');
  assert.notEqual(await fake.head(QUERY), null);
  assert.deepEqual(await fake.delete(QUERY, { expectedRevision: 1 }), { deleted: true, replayed: false });
  assert.deepEqual(await fake.delete(QUERY, { expectedRevision: 1 }), { deleted: false, replayed: true });
  assert.equal(await fake.head(QUERY), null);
  await expectCode(fake.put(RECORD), 'TOMBSTONE_CONFLICT');
  assert.deepEqual(fake.stats(), { active: 0, tombstones: 1 });
});

test('expiry converts an orphan to a tombstone and blocks intent/idempotency reuse', async () => {
  let now = NOW;
  const retryFake = createFakeConditionalStorageProvider({ now: () => now });
  await retryFake.put(RECORD);
  now = Date.parse(RECORD.expiresAt) + 1;
  await expectCode(retryFake.put({ ...RECORD, storageKey: 'internal/reused-before-cleanup' }), 'TOMBSTONE_CONFLICT');
  assert.deepEqual(retryFake.stats(), { active: 0, tombstones: 1 });

  let cleanupNow = NOW;
  const cleanupFake = createFakeConditionalStorageProvider({ now: () => cleanupNow });
  await cleanupFake.put(RECORD);
  cleanupNow = Date.parse(RECORD.expiresAt) + 1;
  assert.deepEqual(await cleanupFake.cleanupExpired(), { expiredCount: 1 });
  assert.equal(await cleanupFake.head(QUERY), null);
  await expectCode(cleanupFake.put({ ...RECORD, storageKey: 'internal/reused-after-expiry' }), 'TOMBSTONE_CONFLICT');
  assert.deepEqual(cleanupFake.stats(), { active: 0, tombstones: 1 });
});

test('cross-tenant and cross-document queries cannot delete or reveal a record', async () => {
  const fake = provider();
  await fake.put(RECORD);
  assert.equal(await fake.head({ ...QUERY, tenantId: 'tenant-b' }), null);
  assert.equal(await fake.head({ ...QUERY, documentId: 'doc_123e4567-e89b-42d3-a456-426614174001' }), null);
  assert.deepEqual(await fake.delete({ ...QUERY, tenantId: 'tenant-b' }, { expectedRevision: 1 }), { deleted: false, replayed: false });
  assert.notEqual(await fake.head(QUERY), null);
});

test('allowlist rejects getters and sensitive values before reading them', async () => {
  const fake = provider();
  for (const operation of ['put', 'head', 'delete']) {
    const input = operation === 'put' ? { ...RECORD } : { ...QUERY };
    for (const field of ['callbackUrl', 'metadataUrl', 'authorization', 'futureField', 'bytes', 'objectKey', 'url']) {
      let read = false;
      Object.defineProperty(input, field, {
        enumerable: true,
        configurable: true,
        get() {
          read = true;
          throw new Error('secret-read');
        },
      });
      const expected = field === 'bytes'
        ? 'BYTES_NOT_ACCEPTED'
        : ['callbackUrl', 'metadataUrl', 'authorization', 'objectKey', 'url'].includes(field)
          ? 'CLIENT_STORAGE_REFERENCE_FORBIDDEN'
          : 'UNSUPPORTED_FIELD';
      await expectCode(fake[operation](input), expected);
      assert.equal(read, false, `${operation}:${field}`);
      delete input[field];
    }
  }
  await expectCode(fake.put({ ...RECORD, storageKey: 'external/key' }), 'INVALID_STORAGE_KEY');
});

test('concurrent put and delete have one commit and retry-safe outcomes', async () => {
  const fake = provider({
    failureInjector: async () => {
      await Promise.resolve();
      return false;
    },
  });
  const puts = await Promise.all([fake.put(RECORD), fake.put(RECORD)]);
  assert.deepEqual(puts.map(({ replayed }) => replayed).sort(), [false, true]);
  const deletes = await Promise.all([fake.delete(QUERY), fake.delete(QUERY)]);
  assert.deepEqual(deletes.map(({ deleted, replayed }) => [deleted, replayed]).sort(), [[false, true], [true, false]]);
  assert.deepEqual(fake.stats(), { active: 0, tombstones: 1 });
});

test('provider failure before commit leaves no mutation; after commit is replayable', async () => {
  let failAfterPut = true;
  const putFake = provider({
    failureInjector: ({ operation, phase }) => operation === 'put' && phase === 'afterCommit' && failAfterPut,
  });
  await expectCode(putFake.put(RECORD), 'PROVIDER_FAILURE');
  failAfterPut = false;
  assert.deepEqual(await putFake.put(RECORD), { stored: true, replayed: true, revision: 1 });

  let failAfterDelete = true;
  const deleteFake = provider({
    failureInjector: ({ operation, phase }) => operation === 'delete' && phase === 'afterCommit' && failAfterDelete,
  });
  await deleteFake.put(RECORD);
  await expectCode(deleteFake.delete(QUERY), 'PROVIDER_FAILURE');
  failAfterDelete = false;
  assert.deepEqual(await deleteFake.delete(QUERY), { deleted: false, replayed: true });
});

test('expired cleanup failure is fail-closed and does not partially move records', async () => {
  let now = NOW;
  const fake = createFakeConditionalStorageProvider({
    now: () => now,
    failureInjector: ({ operation }) => operation === 'cleanup',
  });
  await fake.put(RECORD);
  now = Date.parse(RECORD.expiresAt) + 1;
  await expectCode(fake.cleanupExpired(), 'PROVIDER_FAILURE');
  assert.deepEqual(fake.stats(), { active: 1, tombstones: 0 });
});
