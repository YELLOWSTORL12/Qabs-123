import test from 'node:test';
import assert from 'node:assert/strict';
import { services } from '../infrastructure/cloudflare/workers/qabs-digital-portal-staging/catalog.mjs';

test('company formation catalog exposes every requested service in Arabic and English', () => {
  const required = [
    'formation', 'us_c_corp', 'uk_ltd', 'ein', 'registered_agent',
    'operating_agreement', 'annual_report', 'registered_agent_renewal',
    'good_standing', 'name_reservation', 'certified_copies',
    'expedited_filing', 'foreign_qualification', 'formation_documents'
  ];
  const keys = new Set(services.map(service => service.key));
  for (const key of required) assert.ok(keys.has(key), `missing service: ${key}`);
  for (const service of services.filter(item => item.group === 'company_formation')) {
    assert.ok(service.ar && service.en, `${service.key} needs Arabic and English names`);
    assert.ok(service.scope && service.scope_en, `${service.key} needs bilingual scope`);
    assert.ok(Array.isArray(service.fields) && service.fields.length > 0, `${service.key} needs a request form`);
    const fieldKeys = service.fields.map(field => field[0]);
    assert.equal(new Set(fieldKeys).size, fieldKeys.length, `${service.key} has duplicate form fields`);
    for (const field of service.fields) {
      assert.equal(field.length, 5, `${service.key} field must include key, labels, max length and required flag`);
      assert.ok(Number.isInteger(field[2]) && field[2] > 0, `${service.key} field has invalid max length`);
      assert.equal(typeof field[3], 'boolean', `${service.key} field has invalid required flag`);
    }
  }
});

test('formation catalog does not publish unapproved prices or activate payment', () => {
  const formation = services.filter(item => item.group === 'company_formation');
  for (const service of formation) {
    assert.equal(Object.hasOwn(service, 'price'), false, `${service.key} must not publish an unapproved price`);
    assert.equal(Object.hasOwn(service, 'price_cents'), false, `${service.key} must not publish an unapproved price`);
  }
});

import { QS_JS } from '../infrastructure/cloudflare/workers/qabs-digital-portal-staging/services-ui-packed.mjs';

test('formation service routes accept underscores and dispatch to the service form', () => {
  assert.ok(QS_JS.includes('([a-z_]+)'), 'service route must allow underscores in catalog keys');
  assert.ok(QS_JS.includes('await I(e[1],e[2])'), 'matched service keys must be passed to the dynamic service form');
});
