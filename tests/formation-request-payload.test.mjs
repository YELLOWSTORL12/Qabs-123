import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { buildFormationServiceRequest } from '../src/services/formationRequestPayload.mjs';

test('builds a server-compatible LLC formation draft using only catalog fields', () => {
  const request = buildFormationServiceRequest({
    companyName: '  Acme   Ventures  ',
    stateCode: 'wy',
    businessActivity: 'Online retail and software services',
    packageName: 'Complete',
    addonNames: ['EIN', 'Operating Agreement'],
    language: 'en',
    attemptId: 'qa-attempt-1'
  });

  assert.equal(request.service, 'formation');
  assert.equal(request.title, 'US LLC formation request');
  assert.equal(request.attempt_id, 'qa-attempt-1');
  assert.deepEqual(Object.keys(request.payload).sort(), ['activity', 'company_name', 'state']);
  assert.equal(request.payload.company_name, 'Acme Ventures');
  assert.equal(request.payload.state, 'WY');
  assert.match(request.payload.activity, /Business activity: Online retail and software services/);
  assert.match(request.payload.activity, /Requested package: Complete/);
  assert.match(request.payload.activity, /Requested add-ons: EIN, Operating Agreement/);
  assert.match(request.payload.activity, /no government filing/i);
  assert.ok(request.payload.activity.length <= 1500);
});

test('builds Arabic request details without adding owner identity fields', () => {
  const request = buildFormationServiceRequest({
    companyName: 'شركة تجريبية',
    stateCode: 'DE',
    businessActivity: 'خدمات رقمية',
    packageName: 'المتكاملة',
    addonNames: [],
    language: 'ar',
    attemptId: 'qa-attempt-ar'
  });

  assert.equal(request.title, 'طلب تأسيس شركة LLC');
  assert.match(request.payload.activity, /النشاط التجاري: خدمات رقمية/);
  assert.match(request.payload.activity, /الباقة المطلوبة: المتكاملة/);
  assert.match(request.payload.activity, /طلب معاينة فقط/);
  assert.deepEqual(Object.keys(request.payload).sort(), ['activity', 'company_name', 'state']);
});

test('rejects incomplete or invalid formation request data', () => {
  const base = {
    companyName: 'Acme',
    stateCode: 'WY',
    businessActivity: 'Online retail',
    packageName: 'Starter',
    addonNames: [],
    attemptId: 'qa-attempt'
  };

  assert.throws(() => buildFormationServiceRequest({ ...base, companyName: '' }), /company_name_required/);
  assert.throws(() => buildFormationServiceRequest({ ...base, stateCode: 'WYO' }), /state_code_invalid/);
  assert.throws(() => buildFormationServiceRequest({ ...base, businessActivity: '' }), /business_activity_required/);
  assert.throws(() => buildFormationServiceRequest({ ...base, packageName: '' }), /package_required/);
  assert.throws(() => buildFormationServiceRequest({ ...base, attemptId: '' }), /attempt_id_required/);
  assert.throws(() => buildFormationServiceRequest({ ...base, businessActivity: 'x'.repeat(1500) }), /activity_details_too_long/);
});

test('formation wizard saves a server draft and does not fabricate agent or owner data', () => {
  const source = readFileSync(new URL('../src/components/FormationWizardModal.tsx', import.meta.url), 'utf8');

  assert.match(source, /api\.createServiceRequest\(request\)/);
  assert.match(source, /buildFormationServiceRequest/);
  assert.match(source, /authStatus !== 'authenticated'/);
  assert.match(source, /Save Request Draft/);
  assert.match(source, /C-Corp — not available in this Preview flow/);
  assert.doesNotMatch(source, /addCompany|founder@qabs1\.store|30 N Gould St|1201 N Orange St|ownerName|ownerEmail|ownerCountry/);
  assert.doesNotMatch(source, /stateFilingFee|pkg\.price|addon\.price|grandTotal/);
});
