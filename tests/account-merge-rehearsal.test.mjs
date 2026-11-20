import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planAccountRehearsal } from '../scripts/account-merge-rehearsal.mjs';

test('new user is a candidate only; no account is written', () => {
  assert.deepEqual(planAccountRehearsal([{id:'a',email:'a@example.test'}], []), {rows:[{sourceIndex:0,status:'candidate_only'}],conflicts:0});
});
test('same email and ID only identifies a candidate, not a verified login', () => {
  let r=planAccountRehearsal([{id:'a',email:' A@example.test '}],[{id:'a',email:'a@example.test'}]);
  assert.equal(r.rows[0].status,'same_identity_candidate');
});
test('same email but different IDs requires review', () => {
  let r=planAccountRehearsal([{id:'a',email:'a@example.test'}],[{id:'b',email:'a@example.test'}]);
  assert.equal(r.rows[0].status,'manual_identity_review'); assert.equal(r.conflicts,1);
});
test('same ID with different emails requires review', () => {
  let r=planAccountRehearsal([{id:'a',email:'one@example.test'}],[{id:'a',email:'two@example.test'}]);
  assert.equal(r.rows[0].status,'manual_identity_review');
});
test('crossed email and ID matches require review', () => {
  let r=planAccountRehearsal([{id:'a',email:'one@example.test'}],[{id:'a',email:'two@example.test'},{id:'b',email:'one@example.test'}]);
  assert.equal(r.rows[0].status,'manual_identity_review');
});
test('duplicate source identities do not become candidates', () => {
  let r=planAccountRehearsal([{id:'a',email:'same@example.test'},{id:'b',email:'SAME@example.test'}],[]);
  assert.equal(r.conflicts,2); assert.ok(r.rows.every(x=>x.status==='source_conflict'));
});
test('ambiguous destination and incomplete fixtures fail closed', () => {
  assert.throws(()=>planAccountRehearsal([], [{id:'a',email:'x@example.test'},{id:'b',email:'x@example.test'}]), /ambiguous_destination/);
  assert.throws(()=>planAccountRehearsal([{id:'',email:'x@example.test'}], []), /invalid_fixture/);
});
test('result omits emails, ids, hashes, roles, and sessions', () => {
  const r=planAccountRehearsal([{id:'secret-id',email:'secret@example.test',password_hash:'secret-hash',role:'admin',session:'secret-session'}],[]);
  const text=JSON.stringify(r); assert.ok(!text.includes('secret'));
});
