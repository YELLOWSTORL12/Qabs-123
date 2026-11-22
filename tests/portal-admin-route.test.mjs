import test from 'node:test';
import assert from 'node:assert/strict';
import portalWorker from '../infrastructure/cloudflare/workers/qabs-123-preview-c31cc600/worker.js';

test('legacy admin URL redirects to the authenticated Studio admin route', async () => {
  for (const path of ['/admin', '/admin/']) {
    const response = await portalWorker.fetch(new Request(`https://portal.qabs1.store${path}`), {}, {});
    assert.equal(response.status, 302);
    assert.equal(response.headers.get('location'), 'https://portal.qabs1.store/studio#/admin');
  }
});

test('legacy password recovery URL redirects to the current Studio login', async () => {
  const response = await portalWorker.fetch(new Request('https://portal.qabs1.store/forgot-password'), {}, {});
  assert.equal(response.status, 302);
  assert.equal(response.headers.get('location'), 'https://portal.qabs1.store/studio');
});
