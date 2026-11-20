import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInMemoryStorageAdapter,
  StorageBoundaryError,
  STORAGE_MAX_BYTES,
  STORAGE_MAX_TTL_MS,
  STORAGE_MIN_TTL_MS,
} from '../../services/storage-boundary/index.mjs';

const DOC = 'doc_123e4567-e89b-42d3-a456-426614174000';
const OTHER_DOC = 'doc_123e4567-e89b-42d3-a456-426614174001';
const CREATED_AT = '2026-11-09T18:00:00.000Z';
const CREATED_MS = Date.parse(CREATED_AT);

function reservation(overrides = {}) {
  return {
    tenantId: 'tenant-a',
    documentId: DOC,
    intentId: 'upi_intent_001',
    idempotencyKey: 'idempotency-001',
    contentType: 'application/pdf',
    sizeBytes: 1024,
    createdAt: CREATED_AT,
    expiresAt: new Date(CREATED_MS + STORAGE_MIN_TTL_MS).toISOString(),
    ...overrides,
  };
}

function adapter(options = {}) {
  return createInMemoryStorageAdapter({
    now: () => CREATED_MS + 60_000,
    keyFactory: async ({ intentId }) => `internal/synthetic-${intentId}`,
    ...options,
  });
}

async function expectCode(promise, code) {
  await assert.rejects(promise, (error) => {
    assert.ok(error instanceof StorageBoundaryError);
    assert.equal(error.code, code);
    return true;
  });
}

test('reservation binds tenant/document/intent and never returns internal key, URL, or bytes', async () => {
  const storage = adapter();
  const result = await storage.reserve(reservation());
  assert.equal(result.replayed, false);
  assert.deepEqual(result.reservation, {
    tenantId: 'tenant-a',
    documentId: DOC,
    intentId: 'upi_intent_001',
    contentType: 'application/pdf',
    sizeBytes: 1024,
    createdAt: CREATED_AT,
    expiresAt: new Date(CREATED_MS + STORAGE_MIN_TTL_MS).toISOString(),
    status: 'reserved',
  });
  assert.equal('storageKey' in result.reservation, false);
  assert.equal('objectKey' in result.reservation, false);
  assert.equal('url' in result.reservation, false);
  assert.equal('bytes' in result.reservation, false);
  const inspected = await storage.inspect();
  assert.equal('storageKey' in inspected[0], false);
});

test('same binding replays idempotently; changed binding conflicts', async () => {
  const storage = adapter();
  const first = await storage.reserve(reservation());
  const replay = await storage.reserve(reservation());
  assert.equal(replay.replayed, true);
  assert.deepEqual(replay.reservation, first.reservation);
  await expectCode(storage.reserve(reservation({ sizeBytes: 2048 })), 'IDEMPOTENCY_CONFLICT');
  await expectCode(storage.reserve(reservation({ tenantId: 'tenant-b' })), 'IDEMPOTENCY_CONFLICT');
});

test('claim is one-time and rejects cross-tenant/document claims', async () => {
  const storage = adapter();
  await storage.reserve(reservation());
  const claim = await storage.claim({ tenantId: 'tenant-a', documentId: DOC, intentId: 'upi_intent_001' });
  assert.equal(claim.reservation.status, 'claimed');
  await expectCode(storage.claim({ tenantId: 'tenant-a', documentId: DOC, intentId: 'upi_intent_001' }), 'RACE_CONFLICT');
  await expectCode(storage.claim({ tenantId: 'tenant-b', documentId: DOC, intentId: 'upi_intent_001' }), 'NOT_FOUND');
  await expectCode(storage.claim({ tenantId: 'tenant-a', documentId: OTHER_DOC, intentId: 'upi_intent_001' }), 'NOT_FOUND');
});

test('concurrent claims produce one winner and one race conflict', async () => {
  const storage = adapter();
  await storage.reserve(reservation());
  const outcomes = await Promise.allSettled([
    storage.claim({ tenantId: 'tenant-a', documentId: DOC, intentId: 'upi_intent_001' }),
    storage.claim({ tenantId: 'tenant-a', documentId: DOC, intentId: 'upi_intent_001' }),
  ]);
  assert.equal(outcomes.filter((outcome) => outcome.status === 'fulfilled').length, 1);
  assert.equal(outcomes.filter((outcome) => outcome.status === 'rejected' && outcome.reason.code === 'RACE_CONFLICT').length, 1);
});

test('expiry is enforced and cleanup removes expired orphan reservations', async () => {
  let now = CREATED_MS + 60_000;
  const storage = createInMemoryStorageAdapter({
    now: () => now,
    keyFactory: () => 'internal/synthetic-key',
  });
  await storage.reserve(reservation());
  now = CREATED_MS + STORAGE_MIN_TTL_MS + 1;
  await expectCode(storage.claim({ tenantId: 'tenant-a', documentId: DOC, intentId: 'upi_intent_001' }), 'INTENT_EXPIRED');
  assert.deepEqual(await storage.cleanupOrphans(), { deletedCount: 1 });
  assert.deepEqual(await storage.inspect(), []);
});

test('TTL and size bounds are enforced without accepting bytes or client keys', async () => {
  const storage = adapter();
  for (const ttlMs of [STORAGE_MIN_TTL_MS - 1, STORAGE_MAX_TTL_MS + 1]) {
    await expectCode(storage.reserve(reservation({ expiresAt: new Date(CREATED_MS + ttlMs).toISOString() })), 'INVALID_TTL');
  }
  await storage.reserve(reservation({
    intentId: 'upi_intent_002',
    idempotencyKey: 'idempotency-002',
    expiresAt: new Date(CREATED_MS + STORAGE_MAX_TTL_MS).toISOString(),
    sizeBytes: STORAGE_MAX_BYTES,
  }));
  await expectCode(storage.reserve(reservation({ intentId: 'upi_intent_003', idempotencyKey: 'idempotency-003', sizeBytes: STORAGE_MAX_BYTES + 1 })), 'PAYLOAD_TOO_LARGE');
  await expectCode(storage.reserve(reservation({ intentId: 'upi_intent_004', idempotencyKey: 'idempotency-004', bytes: new Uint8Array([1]) })), 'BYTES_NOT_ACCEPTED');
  await expectCode(storage.reserve(reservation({ intentId: 'upi_intent_005', idempotencyKey: 'idempotency-005', objectKey: 'client-chosen' })), 'CLIENT_STORAGE_REFERENCE_FORBIDDEN');
  await expectCode(storage.reserve(reservation({ intentId: 'upi_intent_006', idempotencyKey: 'idempotency-006', callbackUrl: 'https://example.invalid/callback' })), 'UNSUPPORTED_FIELD');
  await expectCode(storage.reserve(reservation({ intentId: 'upi_intent_007', idempotencyKey: 'idempotency-007', metadataUrl: 'https://example.invalid/metadata' })), 'UNSUPPORTED_FIELD');
  await expectCode(storage.reserve(reservation({ intentId: 'upi_intent_008', idempotencyKey: 'idempotency-008', authorization: 'Bearer synthetic' })), 'UNSUPPORTED_FIELD');
  await expectCode(storage.reserve(reservation({ intentId: 'upi_intent_009', idempotencyKey: 'idempotency-009', contentType: 'application/zip' })), 'UNSUPPORTED_MEDIA_TYPE');
  await expectCode(storage.reserve(reservation({ intentId: 'upi_intent_010', idempotencyKey: 'idempotency-010', futureField: 'not-supported' })), 'UNSUPPORTED_FIELD');
});

test('strict claim allowlist rejects future and sensitive fields without leaking values', async () => {
  const storage = adapter();
  await storage.reserve(reservation({ intentId: 'upi_intent_claim_allowlist', idempotencyKey: 'idempotency-claim-allowlist' }));
  for (const field of ['callbackUrl', 'metadataUrl', 'authorization', 'futureField']) {
    const input = {
      tenantId: 'tenant-a',
      documentId: DOC,
      intentId: 'upi_intent_claim_allowlist',
      [field]: 'synthetic-secret-value',
    };
    await assert.rejects(storage.claim(input), (error) => {
      assert.equal(error.code, 'UNSUPPORTED_FIELD');
      assert.equal(error.status, 400);
      assert.equal(error.message, 'UNSUPPORTED_FIELD');
      assert.equal(error.message.includes('synthetic-secret-value'), false);
      return true;
    });
  }
  const claimed = await storage.claim({
    tenantId: 'tenant-a',
    documentId: DOC,
    intentId: 'upi_intent_claim_allowlist',
  });
  assert.equal(claimed.reservation.status, 'claimed');
});

test('provider failures are injected and fail closed without leaking input', async () => {
  const storage = adapter({
    failureInjector: (operation) => operation === 'reserve',
  });
  await expectCode(storage.reserve(reservation()), 'PROVIDER_FAILURE');
});

test('concurrent reservations are atomic and key generation occurs once', async () => {
  let keyCalls = 0;
  const storage = adapter({
    keyFactory: async ({ intentId }) => {
      keyCalls += 1;
      await Promise.resolve();
      return `internal/concurrent-${intentId}`;
    },
  });
  const outcomes = await Promise.all([
    storage.reserve(reservation({ intentId: 'concurrent-intent', idempotencyKey: 'concurrent-idem' })),
    storage.reserve(reservation({ intentId: 'concurrent-intent', idempotencyKey: 'concurrent-idem' })),
  ]);
  assert.deepEqual(outcomes.map((outcome) => outcome.replayed).sort(), [false, true]);
  assert.equal(keyCalls, 1);
});

test('invalid key-factory output fails closed without creating a reservation', async () => {
  const storage = adapter({ keyFactory: () => 'client-chosen-key' });
  await expectCode(
    storage.reserve(reservation({ intentId: 'bad-key-intent', idempotencyKey: 'bad-key-idem' })),
    'INTERNAL_KEY_GENERATION_FAILED',
  );
  assert.deepEqual(await storage.inspect(), []);
});

test('idempotency is scoped to the intent binding and does not cross-replay', async () => {
  const storage = adapter();
  const first = await storage.reserve(reservation({
    intentId: 'scope-intent-a',
    idempotencyKey: 'same-idem-key',
  }));
  const second = await storage.reserve(reservation({
    intentId: 'scope-intent-b',
    idempotencyKey: 'same-idem-key',
  }));
  assert.equal(first.replayed, false);
  assert.equal(second.replayed, false);
  assert.notEqual(first.reservation.intentId, second.reservation.intentId);
  await expectCode(
    storage.reserve(reservation({
      intentId: 'scope-intent-a',
      idempotencyKey: 'same-idem-key',
      tenantId: 'tenant-b',
    })),
    'IDEMPOTENCY_CONFLICT',
  );
});

test('failed reserve and cleanup leave no partial mutation', async () => {
  const reserveFailure = adapter({
    failureInjector: (operation) => operation === 'reserve',
  });
  await expectCode(
    reserveFailure.reserve(reservation({
      intentId: 'failed-reserve',
      idempotencyKey: 'failed-reserve-idem',
    })),
    'PROVIDER_FAILURE',
  );
  assert.deepEqual(await reserveFailure.inspect(), []);

  let now = CREATED_MS + 60_000;
  const cleanupFailure = createInMemoryStorageAdapter({
    now: () => now,
    keyFactory: () => 'internal/cleanup-failure',
    failureInjector: (operation) => operation === 'cleanup',
  });
  await cleanupFailure.reserve(reservation({
    intentId: 'cleanup-failure',
    idempotencyKey: 'cleanup-failure-idem',
  }));
  now = CREATED_MS + STORAGE_MIN_TTL_MS + 1;
  await expectCode(cleanupFailure.cleanupOrphans(), 'PROVIDER_FAILURE');
  assert.equal((await cleanupFailure.inspect()).length, 1);
});
