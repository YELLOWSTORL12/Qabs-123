/* REVIEW-ONLY SOURCE EVIDENCE
 * Origin: YELLOWSTORL12/QABS-UNIFIED
 * Branch: audit/restored-commerce-isolation-tests
 * Path: tests/tenant-isolation/policy.test.mjs
 * Captured: 2026-11-20
 * Tests synthetic in-memory policy behavior only. No QABS runtime, D1,
 * Cloudflare Worker, customer data, or production authorization is tested.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readSyntheticProduct, PolicyError } from '../experiments/tenant-isolation/policy.mjs';

const records = [
  { id: 'a-product', tenantId: 'tenant-a', name: 'A' },
  { id: 'b-product', tenantId: 'tenant-b', name: 'B' },
];
const principal = role => ({ id: 'user-a', memberships: [{ tenantId: 'tenant-a', role }] });
const read = (p, t, id) => readSyntheticProduct(p, t, id, records);
const rejects = (fn, code) => assert.throws(fn, e => e instanceof PolicyError && e.code === code);
for (const role of ['owner', 'manager', 'viewer']) {
  test(`${role}: reads own product`, () => assert.equal(read(principal(role), 'tenant-a', 'a-product').name, 'A'));
  test(`${role}: cannot select foreign tenant`, () => rejects(() => read(principal(role), 'tenant-b', 'b-product'), 'FORBIDDEN'));
  test(`${role}: cannot read foreign ID under own tenant`, () => rejects(() => read(principal(role), 'tenant-a', 'b-product'), 'NOT_FOUND'));
}
test('missing identity rejected', () => rejects(() => read(null, 'tenant-a', 'a-product'), 'UNAUTHENTICATED'));
test('unknown role rejected', () => rejects(() => read(principal('guest'), 'tenant-a', 'a-product'), 'FORBIDDEN'));
test('tenant injection string cannot select another tenant', () => rejects(() => read(principal('owner'), "tenant-a' OR 1=1--", 'b-product'), 'FORBIDDEN'));
test('non-string identifier rejected', () => rejects(() => read(principal('owner'), ['tenant-a'], 'b-product'), 'INVALID_INPUT'));
test('tenant B owner can read B', () => assert.equal(read({ id: 'user-b', memberships: [{ tenantId: 'tenant-b', role: 'owner' }] }, 'tenant-b', 'b-product').name, 'B'));
