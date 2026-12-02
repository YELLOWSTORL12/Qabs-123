import test from 'node:test';
import assert from 'node:assert/strict';
import { storeContent } from '../infrastructure/cloudflare/workers/qabs-digital-portal-staging/store-content.mjs';
import { defaultTheme } from '../infrastructure/cloudflare/workers/qabs-digital-portal-staging/theme-schema.mjs';
import { getTemplates } from '../infrastructure/cloudflare/workers/qabs-digital-portal-staging/templates-packed.mjs';
import { resolveStoreTemplate } from '../infrastructure/cloudflare/workers/qabs-digital-portal-staging/store-content.mjs';

const draftId = '550e8400-e29b-41d4-a716-446655440000';
const draft = { id: draftId, template_key: 'classic-store', name: 'Owner Shop' };

function setup({ stored = null, changes = 1, ownerId = 'owner-1', templateKey = 'classic-store' } = {}) {
  const selectedDraft = { ...draft, template_key: templateKey };
  const state = { inserts: [], updates: [], reads: [] };
  const DB = {
    prepare(sql) {
      let values = [];
      return {
        bind(...args) { values = args; return this; },
        async first() {
          if (sql.includes('SELECT id,template_key,name FROM store_drafts')) {
            return values[0] === draftId && values[1] === ownerId ? selectedDraft : null;
          }
          if (sql.includes('SELECT config,revision FROM store_draft_content')) {
            state.reads.push(values);
            return stored;
          }
          if (sql.includes('SELECT config FROM store_draft_content')) return stored ? { config: stored.config } : null;
          return null;
        },
        async run() {
          if (sql.includes('INSERT INTO store_draft_content')) state.inserts.push({ sql, values });
          if (sql.includes('UPDATE store_draft_content')) state.updates.push({ sql, values });
          return { success: true, meta: { changes } };
        }
      };
    }
  };
  return { DB, state };
}

function helpers() {
  return {
    user: async () => ({ id: 'owner-1' }),
    fail(code, status = 400) { const error = new Error(code); error.status = status; throw error; },
    json: (value, status = 200) => Response.json(value, { status }),
    read: async request => request.json(),
    keys(value, allowed) {
      if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(key => !allowed.includes(key))) {
        throw new Error('invalid_fields');
      }
      return value;
    },
    rate: async () => {}
  };
}

function contentConfig(template) {
  return {
    nameAr: 'متجر قبس',
    nameEn: 'QABS Store',
    slug: 'owner-preview-shop',
    templateId: 'tpl_tech_dark',
    taglineAr: 'متجر تجريبي',
    taglineEn: 'Preview store',
    accent: '#c69a42',
    aboutAr: '',
    aboutEn: '',
    contactEmail: '',
    shippingAr: '',
    shippingEn: '',
    returnsAr: '',
    returnsEn: '',
    products: [{
      id: 'p1',
      titleAr: 'منتج تجريبي',
      titleEn: 'Preview product',
      descriptionAr: '',
      descriptionEn: '',
      price: 100,
      stock: 5,
      category: 'collection-1',
      image: 0,
      enabled: true
    }],
    theme: defaultTheme(template)
  };
}

test('store content GET returns a safe server default for the authenticated owner draft', async () => {
  const templates = await getTemplates();
  const template = resolveStoreTemplate(templates, 'classic-store', 'Owner Shop');
  assert.ok(template);
  const { DB } = setup({ templateKey: template.key });
  const response = await storeContent(
    new Request('https://preview.qabs1.store/studio/api/store-content/' + draftId),
    { DB },
    '/api/store-content/' + draftId,
    helpers()
  );
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.draftId, draftId);
  assert.equal(payload.templateKey, 'classic-store');
  assert.equal(payload.revision, 0);
  assert.equal(payload.published, false);
  assert.equal(payload.payments, false);
  assert.equal(payload.config.nameEn, 'Owner Shop');
  assert.equal(payload.config.slug, '');
  assert.equal(payload.config.templateId, 'tpl_aqua_modern');
  assert.equal(payload.config.theme.layout, template.layout);
});

test('store content PUT persists a validated config with revision one and keeps publication disabled', async () => {
  const templates = await getTemplates();
  const template = templates.catalog[0];
  assert.ok(template, 'No packed templates were available: ' + JSON.stringify(templates.catalog));
  
  const { DB, state } = setup({ templateKey: template.key });
  const config = contentConfig(template);
  const response = await storeContent(
    new Request('https://preview.qabs1.store/studio/api/store-content/' + draftId, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ revision: 0, config })
    }),
    { DB },
    '/api/store-content/' + draftId,
    helpers()
  );
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.saved, true);
  assert.equal(payload.revision, 1);
  assert.equal(payload.published, false);
  assert.equal(payload.payments, false);
  assert.equal(state.inserts.length, 1);
  assert.equal(state.inserts[0].values[0], draftId);
  assert.equal(state.inserts[0].values[1], 'owner-1');
  assert.equal(JSON.parse(state.inserts[0].values[2]).nameEn, 'QABS Store');
  assert.equal(JSON.parse(state.inserts[0].values[2]).slug, 'owner-preview-shop');
  assert.equal(JSON.parse(state.inserts[0].values[2]).templateId, 'tpl_tech_dark');
});

test('store content refuses a stale revision without reporting a successful save', async () => {
  const templates = await getTemplates();
  const template = resolveStoreTemplate(templates, 'classic-store', 'Owner Shop');
  assert.ok(template);
  const { DB, state } = setup({ changes: 0, templateKey: template.key });
  await assert.rejects(
    () => storeContent(
      new Request('https://preview.qabs1.store/studio/api/store-content/' + draftId, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ revision: 1, config: contentConfig(template) })
      }),
      { DB },
      '/api/store-content/' + draftId,
      helpers()
    ),
    error => error.status === 409 && error.message === 'store_revision_conflict'
  );
  assert.equal(state.updates.length, 1);
});
