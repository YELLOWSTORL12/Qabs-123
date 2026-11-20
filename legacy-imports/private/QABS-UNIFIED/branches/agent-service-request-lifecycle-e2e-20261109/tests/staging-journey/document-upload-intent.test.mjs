import test from 'node:test';
import assert from 'node:assert/strict';
import { json } from '../../apps/staging-journey/worker.mjs';
import {
  UPLOAD_INTENT_MAX_BYTES,
  UPLOAD_INTENT_MAX_TTL_MS,
  UPLOAD_INTENT_MIN_TTL_MS,
  UPLOAD_INTENT_TTL_MS,
} from '../../services/document-upload-intent/index.mjs';
import { documentUploadIntentRoute } from '../../services/document-upload-intent/route.mjs';

const DOC_1 = 'doc_123e4567-e89b-42d3-a456-426614174000';
const DOC_2 = 'doc_123e4567-e89b-42d3-a456-426614174001';

function principalEnv(principal, existing = null) {
  const docs = new Map([
    [DOC_1, { documentId: DOC_1, tenantId: 't-1', ownerUserId: 'u-member', status: 'pending', contentType: 'application/pdf', sizeBytes: 10, createdAt: '2026-11-09T18:00:00.000Z', updatedAt: '2026-11-09T18:00:00.000Z' }],
    [DOC_2, { documentId: DOC_2, tenantId: 't-2', ownerUserId: 'u-other', status: 'rejected', contentType: 'image/png', sizeBytes: 20, createdAt: '2026-11-09T18:01:00.000Z', updatedAt: '2026-11-09T18:01:00.000Z' }],
  ]);
  return {
    loadPrincipal: async () => principal,
    loadDocumentMetadata: async (documentId, tenantId) => {
      const record = docs.get(documentId);
      return record && record.tenantId === tenantId ? record : null;
    },
    loadExistingIntent: async () => existing,
    createIntentId: async () => 'upi_123e4567-e89b-42d3-a456-426614174099',
    createNonce: async () => 'nonce_synthetic_123',
    now: () => Date.parse('2026-11-09T18:05:00.000Z'),
    json,
  };
}

function request(documentId, body, method = 'POST') {
  return new Request(`https://local.test/api/documents/${documentId}/upload-intents`, {
    method,
    headers: { 'content-type': 'application/json' },
    body: method === 'POST' ? JSON.stringify(body) : undefined,
  });
}

const validBody = {
  tenantId: 't-1',
  filename: 'identity.pdf',
  contentType: 'application/pdf',
  sizeBytes: 1200,
  idempotencyKey: 'intent-key-001',
};

test('local upload intent binds actor, tenant, document, type, size, filename, expiry, and nonce without storage', async () => {
  const owner = { id: 'u-owner', memberships: [{ tenantId: 't-1', role: 'owner' }] };
  const manager = { id: 'u-manager', memberships: [{ tenantId: 't-1', role: 'manager' }] };
  const member = { id: 'u-member', memberships: [{ tenantId: 't-1', role: 'member' }] };
  const operations = { id: 'u-ops', globalRoles: ['operations'], memberships: [] };

  for (const principal of [owner, manager, member]) {
    const response = await documentUploadIntentRoute(request(DOC_1, validBody), {}, principalEnv(principal));
    assert.equal(response.status, 201);
    const body = await response.json();
    assert.deepEqual(body.uploadIntent, {
      intentId: 'upi_123e4567-e89b-42d3-a456-426614174099',
      documentId: DOC_1,
      tenantId: 't-1',
      actorId: principal.id,
      filename: 'identity.pdf',
      contentType: 'application/pdf',
      sizeBytes: 1200,
      idempotencyKey: 'intent-key-001',
      nonce: 'nonce_synthetic_123',
      createdAt: '2026-11-09T18:05:00.000Z',
      expiresAt: new Date(Date.parse('2026-11-09T18:05:00.000Z') + UPLOAD_INTENT_TTL_MS).toISOString(),
    });
    assert.equal('url' in body.uploadIntent, false);
    assert.equal('objectKey' in body.uploadIntent, false);
    assert.equal('secret' in body.uploadIntent, false);
  }

  const opsResponse = await documentUploadIntentRoute(
    request(DOC_2, { ...validBody, tenantId: 't-2', filename: 'review.png', contentType: 'image/png', idempotencyKey: 'intent-key-002' }),
    {},
    principalEnv(operations),
  );
  assert.equal(opsResponse.status, 201);
  assert.equal((await opsResponse.json()).uploadIntent.tenantId, 't-2');
});

test('upload intent rejects unauthenticated, cross-tenant, non-owner member, and missing operations tenant scope', async () => {
  const owner = { id: 'u-owner', memberships: [{ tenantId: 't-1', role: 'owner' }] };
  const member = { id: 'u-member', memberships: [{ tenantId: 't-1', role: 'member' }] };
  const operations = { id: 'u-ops', globalRoles: ['operations'], memberships: [] };
  assert.equal((await documentUploadIntentRoute(request(DOC_1, validBody), {}, principalEnv(null))).status, 401);
  assert.equal((await documentUploadIntentRoute(request(DOC_2, { ...validBody, tenantId: 't-2' }), {}, principalEnv(owner))).status, 403);
  assert.equal((await documentUploadIntentRoute(request(DOC_2, { ...validBody, tenantId: 't-1' }), {}, principalEnv(member))).status, 404);
  assert.equal((await documentUploadIntentRoute(request(DOC_1, { ...validBody, tenantId: undefined }), {}, principalEnv(operations))).status, 403);
  assert.equal((await documentUploadIntentRoute(request('doc_zz', validBody), {}, principalEnv(owner))).status, 404);
});

test('upload intent enforces state, idempotency conflict, size, media type, and filename bounds', async () => {
  const owner = { id: 'u-owner', memberships: [{ tenantId: 't-1', role: 'owner' }] };
  const existing = {
    intentId: 'upi_existing_001',
    documentId: DOC_1,
    tenantId: 't-1',
    actorId: 'u-owner',
    filename: 'identity.pdf',
    contentType: 'application/pdf',
    sizeBytes: 1200,
    idempotencyKey: 'intent-key-001',
    nonce: 'nonce_existing_1',
    createdAt: '2026-11-09T18:04:00.000Z',
    expiresAt: '2026-11-09T18:09:00.000Z',
  };
  const replay = await documentUploadIntentRoute(request(DOC_1, validBody), {}, principalEnv(owner, existing));
  assert.equal(replay.status, 200);
  assert.equal((await replay.json()).replayed, true);
  const conflict = await documentUploadIntentRoute(request(DOC_1, { ...validBody, sizeBytes: 1300 }), {}, principalEnv(owner, existing));
  assert.equal(conflict.status, 409);
  assert.equal((await conflict.json()).error, 'IDEMPOTENCY_CONFLICT');
  assert.equal((await documentUploadIntentRoute(request(DOC_1, { ...validBody, sizeBytes: UPLOAD_INTENT_MAX_BYTES + 1, idempotencyKey: 'intent-key-003' }), {}, principalEnv(owner))).status, 413);
  assert.equal((await documentUploadIntentRoute(request(DOC_1, { ...validBody, contentType: 'application/zip', idempotencyKey: 'intent-key-004' }), {}, principalEnv(owner))).status, 415);
  assert.equal((await documentUploadIntentRoute(request(DOC_1, { ...validBody, filename: '../secret.pdf', idempotencyKey: 'intent-key-005' }), {}, principalEnv(owner))).status, 400);
  const approvedResponse = await documentUploadIntentRoute(request(DOC_1, { ...validBody, idempotencyKey: 'intent-key-006' }), {}, {
    ...principalEnv(owner),
    loadDocumentMetadata: async () => ({ documentId: DOC_1, tenantId: 't-1', ownerUserId: 'u-member', status: 'approved', contentType: 'application/pdf', sizeBytes: 10, createdAt: 'x', updatedAt: 'x' }),
  });
  assert.equal(approvedResponse.status, 409);
});

test('upload intent enforces inclusive five-to-fifteen minute TTL bounds', async () => {
  const owner = { id: 'u-owner', memberships: [{ tenantId: 't-1', role: 'owner' }] };
  const base = { ...validBody };
  const invalidValues = [1, UPLOAD_INTENT_MIN_TTL_MS - 1, UPLOAD_INTENT_MAX_TTL_MS + 1];
  for (const [index, ttlMs] of invalidValues.entries()) {
    const response = await documentUploadIntentRoute(
      request(DOC_1, { ...base, idempotencyKey: `ttl-invalid-${index}` }),
      {},
      { ...principalEnv(owner), ttlMs },
    );
    assert.equal(response.status, 400);
    assert.equal((await response.json()).error, 'INVALID_TTL');
  }

  const lower = await documentUploadIntentRoute(
    request(DOC_1, { ...base, idempotencyKey: 'ttl-lower-bound' }),
    {},
    { ...principalEnv(owner), ttlMs: UPLOAD_INTENT_MIN_TTL_MS },
  );
  assert.equal(lower.status, 201);
  assert.equal((await lower.json()).uploadIntent.expiresAt, new Date(Date.parse('2026-11-09T18:05:00.000Z') + UPLOAD_INTENT_MIN_TTL_MS).toISOString());

  const upper = await documentUploadIntentRoute(
    request(DOC_1, { ...base, idempotencyKey: 'ttl-upper-bound' }),
    {},
    { ...principalEnv(owner), ttlMs: UPLOAD_INTENT_MAX_TTL_MS },
  );
  assert.equal(upper.status, 201);
  assert.equal((await upper.json()).uploadIntent.expiresAt, new Date(Date.parse('2026-11-09T18:05:00.000Z') + UPLOAD_INTENT_MAX_TTL_MS).toISOString());
});

test('expired idempotency records are not replayed', async () => {
  const owner = { id: 'u-owner', memberships: [{ tenantId: 't-1', role: 'owner' }] };
  const expired = {
    intentId: 'upi_expired_001',
    documentId: DOC_1,
    tenantId: 't-1',
    actorId: 'u-owner',
    filename: 'identity.pdf',
    contentType: 'application/pdf',
    sizeBytes: 1200,
    idempotencyKey: validBody.idempotencyKey,
    nonce: 'nonce_expired_1',
    createdAt: '2026-11-09T17:59:00.000Z',
    expiresAt: '2026-11-09T18:04:00.000Z',
  };
  const response = await documentUploadIntentRoute(request(DOC_1, validBody), {}, principalEnv(owner, expired));
  assert.equal(response.status, 201);
  assert.equal((await response.json()).replayed, false);
});

test('upload route is not an upload path and missing local generators fail closed', async () => {
  const owner = { id: 'u-owner', memberships: [{ tenantId: 't-1', role: 'owner' }] };
  const env = principalEnv(owner);
  assert.equal(await documentUploadIntentRoute(new Request(`https://local.test/api/documents/${DOC_1}/upload`), {}, env), null);
  const missing = await documentUploadIntentRoute(request(DOC_1, validBody), {}, {
    ...env,
    createIntentId: undefined,
    createNonce: undefined,
  });
  assert.equal(missing.status, 503);
});