import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assertStorageProviderContract,
  createFakeStorageProvider,
  StorageProviderContractError,
} from '../../services/storage-provider-contract/index.mjs';

const RECORD = {
  storageKey: 'internal/synthetic-record-001',
  tenantId: 'tenant-a',
  documentId: 'doc_123e4567-e89b-42d3-a456-426614174000',
  intentId: 'intent-provider-001',
  idempotencyKey: 'idem-provider-001',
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

async function expectCode(promise, code) {
  await assert.rejects(promise, (error) => {
    assert.ok(error instanceof StorageProviderContractError);
    assert.equal(error.code, code);
    assert.equal(error.message, code);
    return true;
  });
}

test('fake provider satisfies the narrow metadata-only contract', () => {
  const provider = createFakeStorageProvider();
  assert.equal(assertStorageProviderContract(provider), provider);
});

test('put/head/delete preserve binding and never return internal keys, URLs, or bytes', async () => {
  const provider = createFakeStorageProvider();
  const stored = await provider.put(RECORD);
  assert.deepEqual(stored, { stored: true, replayed: false });
  const metadata = await provider.head(QUERY);
  assert.deepEqual(metadata, {
    tenantId: RECORD.tenantId,
    documentId: RECORD.documentId,
    intentId: RECORD.intentId,
    contentType: RECORD.contentType,
    sizeBytes: RECORD.sizeBytes,
    createdAt: RECORD.createdAt,
    expiresAt: RECORD.expiresAt,
  });
  assert.equal('storageKey' in metadata, false);
  assert.equal('objectKey' in metadata, false);
  assert.equal('url' in metadata, false);
  assert.equal('bytes' in metadata, false);
  assert.equal('idempotencyKey' in metadata, false);
  assert.deepEqual(await provider.delete(QUERY), { deleted: true });
  assert.equal(await provider.head(QUERY), null);
});

test('same internal binding replays; conflicting binding is rejected', async () => {
  const provider = createFakeStorageProvider();
  assert.deepEqual(await provider.put(RECORD), { stored: true, replayed: false });
  assert.deepEqual(await provider.put(RECORD), { stored: true, replayed: true });
  await expectCode(provider.put({ ...RECORD, tenantId: 'tenant-b' }), 'BINDING_CONFLICT');
  assert.deepEqual(await provider.inspect(), [
    {
      tenantId: RECORD.tenantId,
      documentId: RECORD.documentId,
      intentId: RECORD.intentId,
      contentType: RECORD.contentType,
      sizeBytes: RECORD.sizeBytes,
      createdAt: RECORD.createdAt,
      expiresAt: RECORD.expiresAt,
    },
  ]);
});

test('cross-tenant and cross-document queries do not reveal provider records', async () => {
  const provider = createFakeStorageProvider();
  await provider.put(RECORD);
  assert.equal(await provider.head({ ...QUERY, tenantId: 'tenant-b' }), null);
  assert.equal(await provider.head({ ...QUERY, documentId: 'doc_123e4567-e89b-42d3-a456-426614174001' }), null);
  assert.deepEqual(await provider.delete({ ...QUERY, tenantId: 'tenant-b' }), { deleted: false });
  assert.deepEqual(await provider.inspect(), [
    {
      tenantId: RECORD.tenantId,
      documentId: RECORD.documentId,
      intentId: RECORD.intentId,
      contentType: RECORD.contentType,
      sizeBytes: RECORD.sizeBytes,
      createdAt: RECORD.createdAt,
      expiresAt: RECORD.expiresAt,
    },
  ]);
});

test('unknown and transport fields are rejected before their values are read', async () => {
  const provider = createFakeStorageProvider();
  for (const operation of ['put', 'head', 'delete']) {
    const input = operation === 'put' ? { ...RECORD } : { ...QUERY };
    for (const field of ['callbackUrl', 'metadataUrl', 'authorization', 'futureField', 'bytes', 'objectKey', 'url']) {
      let valueRead = false;
      Object.defineProperty(input, field, {
        enumerable: true,
        configurable: true,
        get() {
          valueRead = true;
          throw new Error('value-read');
        },
      });
      const expected = ['bytes'].includes(field)
        ? 'BYTES_NOT_ACCEPTED'
        : ['objectKey', 'url', 'callbackUrl', 'metadataUrl', 'authorization'].includes(field)
          ? 'CLIENT_STORAGE_REFERENCE_FORBIDDEN'
          : 'UNSUPPORTED_FIELD';
      await expectCode(provider[operation](input), expected);
      assert.equal(valueRead, false, `${operation}:${field}`);
      delete input[field];
    }
  }
});

test('provider failure injection is deterministic and code-only', async () => {
  const provider = createFakeStorageProvider({ failureInjector: (operation) => operation === 'head' });
  await expectCode(provider.head(QUERY), 'PROVIDER_FAILURE');
  const throwingProvider = createFakeStorageProvider({ failureInjector: () => { throw new Error('synthetic-provider-secret'); } });
  await expectCode(throwingProvider.put(RECORD), 'PROVIDER_FAILURE');
});

test('concurrent puts are one stored write plus one replay', async () => {
  const provider = createFakeStorageProvider({
    failureInjector: async () => {
      await Promise.resolve();
      return false;
    },
  });
  const outcomes = await Promise.all([provider.put(RECORD), provider.put(RECORD)]);
  assert.deepEqual(outcomes.map((outcome) => outcome.replayed).sort(), [false, true]);
  assert.equal(provider.inspect().length, 1);
});

test('concurrent deletes are binding-scoped and only one removes the record', async () => {
  const provider = createFakeStorageProvider({
    failureInjector: async () => {
      await Promise.resolve();
      return false;
    },
  });
  await provider.put(RECORD);
  const outcomes = await Promise.all([provider.delete(QUERY), provider.delete(QUERY)]);
  assert.deepEqual(outcomes.map((outcome) => outcome.deleted).sort(), [false, true]);
  assert.equal(provider.inspect().length, 0);
});

test('provider failures do not partially store or delete metadata', async () => {
  const putFailure = createFakeStorageProvider({ failureInjector: () => true });
  await expectCode(putFailure.put(RECORD), 'PROVIDER_FAILURE');
  assert.deepEqual(putFailure.inspect(), []);

  let fail = false;
  const provider = createFakeStorageProvider({ failureInjector: () => fail });
  await provider.put(RECORD);
  fail = true;
  await expectCode(provider.delete(QUERY), 'PROVIDER_FAILURE');
  fail = false;
  assert.deepEqual(await provider.head(QUERY), {
    tenantId: RECORD.tenantId,
    documentId: RECORD.documentId,
    intentId: RECORD.intentId,
    contentType: RECORD.contentType,
    sizeBytes: RECORD.sizeBytes,
    createdAt: RECORD.createdAt,
    expiresAt: RECORD.expiresAt,
  });
});
