export const EXPECTED_D1_UUID = 'bee3d2a1-def7-4e71-857e-3c21e42f809d';
export const EXPECTED_D1_NAME = 'qabs-isolated-staging-db-20261110';
export const EXPECTED_R2_BUCKET = 'qabs-services-documents-phase2-test-20261124';
export const EXPECTED_WORKER_NAME = 'qabs-isolated-staging-worker';

const FORBIDDEN_TEXT = /production|\bprod\b|\blive\b|fallback|default/i;
const FORBIDDEN_KEY = /secret|token|password|credential/i;
const ALLOWED_RUNTIME_KEYS = new Set([
  'DB', 'DOCUMENTS_R2', 'QABS_STAGING_ENV', 'QABS_STAGING_D1_UUID',
  'QABS_STAGING_D1_NAME', 'QABS_STAGING_DOCUMENTS_R2_BUCKET', 'RECOVERED_FORMATION', 'RECOVERED_DASHBOARD', 'RECOVERED_COMMERCE', 'ENVIRONMENT',
  'environment', 'QABS_ENVIRONMENT'
]);

function fail(message) {
  throw new Error(`isolated-staging guard: ${message}`);
}

function assertPlainObject(value, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail(`${label} must be an object`);
}

function assertAllowedKeys(value, allowed, label) {
  assertPlainObject(value, label);
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) fail(`${label} contains unexpected key ${key}`);
  }
}

function scanForbidden(value, path = 'manifest') {
  if (typeof value === 'string' && FORBIDDEN_TEXT.test(value)) fail(`forbidden production/fallback reference at ${path}`);
  if (Array.isArray(value)) {
    value.forEach((item, index) => scanForbidden(item, `${path}[${index}]`));
    return;
  }
  if (value && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) {
      if (FORBIDDEN_KEY.test(key)) fail(`secret-like key ${path}.${key} is not allowed`);
      if (FORBIDDEN_TEXT.test(key)) fail(`forbidden production/fallback key ${path}.${key}`);
      scanForbidden(item, `${path}.${key}`);
    }
  }
}

export function assertIsolatedManifest(manifest) {
  assertAllowedKeys(manifest, ['name', 'main', 'compatibility_date', 'workers_dev', 'env'], 'manifest');
  if (manifest.name !== EXPECTED_WORKER_NAME) fail('worker name is not the isolated worker');
  if (manifest.workers_dev !== true) fail('workers_dev must be true');
  if (manifest.main !== './entrypoint.mjs') fail('main must point to the isolated entrypoint');
  if ('routes' in manifest && (!Array.isArray(manifest.routes) || manifest.routes.length !== 0)) fail('routes are not allowed');
  for (const key of ['queues', 'kv_namespaces', 'secrets', 'durable_objects']) {
    if (key in manifest) fail(`${key} bindings are not allowed`);
  }
  if (!manifest.env || typeof manifest.env !== 'object' || Array.isArray(manifest.env)) fail('env.staging is required');
  const envNames = Object.keys(manifest.env);
  if (envNames.length !== 1 || envNames[0] !== 'staging') fail('only env.staging is allowed');
  const staging = manifest.env.staging;
  assertAllowedKeys(staging, ['name', 'vars', 'd1_databases', 'r2_buckets', 'services'], 'env.staging');
  if (staging.name !== `${EXPECTED_WORKER_NAME}-staging`) fail('staging worker name is invalid');
  if ('routes' in staging && (!Array.isArray(staging.routes) || staging.routes.length !== 0)) fail('staging routes are not allowed');
  for (const key of ['queues', 'kv_namespaces', 'secrets', 'durable_objects']) {
    if (key in staging) fail(`staging ${key} bindings are not allowed`);
  }
  const expectedServices = { RECOVERED_FORMATION: 'qabs-recovered-formation-staging-20261110', RECOVERED_DASHBOARD: 'qabs-recovered-dashboard-staging-20261110', RECOVERED_COMMERCE: 'qabs-recovered-commerce-staging-20261110' };
  if (!Array.isArray(staging.services) || staging.services.length !== 3) fail('exactly three approved Staging service bindings are required');
  for (const binding of staging.services) {
    if (!binding || binding.type !== 'service' || expectedServices[binding.name] !== binding.service) fail('unexpected Staging service binding');
  }
  if (!staging.vars || typeof staging.vars !== 'object' || Array.isArray(staging.vars)) fail('staging vars are required');
  const vars = staging.vars;
  const storesUuid = vars.QABS_STAGING_STORES_D1_UUID;
  if (vars.QABS_STAGING_ENV !== 'staging' || vars.QABS_STAGING_AUTH_D1_UUID !== EXPECTED_AUTH_UUID || vars.QABS_STAGING_SERVICES_D1_UUID !== EXPECTED_AUTH_UUID || vars.QABS_STAGING_AUTH_D1_NAME !== EXPECTED_AUTH_NAME || vars.QABS_STAGING_STORES_D1_NAME !== EXPECTED_STORES_NAME || vars.QABS_STAGING_DOCUMENTS_R2_BUCKET !== EXPECTED_R2_BUCKET) fail('split staging vars mismatch');
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(storesUuid || '') || storesUuid === EXPECTED_AUTH_UUID || storesUuid === EXPECTED_D1_UUID) fail('invalid or non-isolated stores D1 identity');
  const allowedVars = ['QABS_STAGING_ENV','QABS_STAGING_AUTH_D1_UUID','QABS_STAGING_SERVICES_D1_UUID','QABS_STAGING_AUTH_D1_NAME','QABS_STAGING_STORES_D1_UUID','QABS_STAGING_STORES_D1_NAME','QABS_STAGING_DOCUMENTS_R2_BUCKET'];
  if (Object.keys(vars).some(key => !allowedVars.includes(key))) fail('extra staging vars are not allowed');
  if (!Array.isArray(staging.d1_databases) || staging.d1_databases.length !== 3) fail('three split D1 bindings required');
  const expected = {AUTH_DB:[EXPECTED_AUTH_UUID,EXPECTED_AUTH_NAME],SERVICES_DB:[EXPECTED_AUTH_UUID,EXPECTED_AUTH_NAME],STORES_DB:[storesUuid,EXPECTED_STORES_NAME]};
  const seen = new Set();
  for (const d1 of staging.d1_databases) {
    assertAllowedKeys(d1, ['binding','database_id','database_name'], 'D1 binding');
    if (!expected[d1.binding] || seen.has(d1.binding) || d1.database_id !== expected[d1.binding][0] || d1.database_name !== expected[d1.binding][1]) fail('D1 binding is not the expected isolated target');
    seen.add(d1.binding);
  }
  if (!Array.isArray(staging.r2_buckets) || staging.r2_buckets.length !== 1) fail('exactly one R2 binding is required');
  const r2 = staging.r2_buckets[0];
  assertAllowedKeys(r2, ['binding', 'bucket_name'], 'R2 binding');
  if (r2.binding !== 'DOCUMENTS_R2' || r2.bucket_name !== EXPECTED_R2_BUCKET) fail('R2 binding is not the approved isolated target');
  if ('env' in r2 || 'environment' in r2) fail('R2 binding may not select another environment');
  scanForbidden(manifest);
  return true;
}

export function assertLegacyUnitRuntime(env) {
  assertPlainObject(env, 'runtime env');
  for (const key of Object.keys(env)) {
    if (!ALLOWED_RUNTIME_KEYS.has(key)) fail(`unexpected runtime binding/key ${key}`);
    if (FORBIDDEN_KEY.test(key)) fail(`secret-like runtime key ${key} is not allowed`);
  }
  if (env.QABS_STAGING_ENV !== 'staging') fail('QABS_STAGING_ENV must be staging');
  if (env.QABS_STAGING_D1_UUID !== EXPECTED_D1_UUID) fail('runtime D1 UUID mismatch');
  if (env.QABS_STAGING_D1_NAME !== EXPECTED_D1_NAME) fail('runtime D1 name mismatch');
  if (env.QABS_STAGING_DOCUMENTS_R2_BUCKET !== EXPECTED_R2_BUCKET) fail('runtime R2 bucket mismatch');
  if (!env.DB || !env.DOCUMENTS_R2) fail('DB and DOCUMENTS_R2 bindings are both required');
  for (const key of ['RECOVERED_FORMATION', 'RECOVERED_DASHBOARD', 'RECOVERED_COMMERCE']) {
    if (!env[key] || typeof env[key].fetch !== 'function') fail(`${key} service binding is required`);
  }
  for (const key of ['ENVIRONMENT', 'environment', 'QABS_ENVIRONMENT']) {
    if (key in env && env[key] !== 'staging') fail(`${key} must be staging`);
  }
  return true;
}

// Runtime refuses the legacy DB binding entirely. These identifiers must be
// checked against the deployment manifest and Cloudflare before any release.
export const EXPECTED_AUTH_NAME = 'qabs-services-phase2-test-20261124';
export const EXPECTED_AUTH_UUID = 'e1e71a81-32d6-43fb-9259-9fcaceeeda5f';
export const EXPECTED_STORES_NAME = 'qabs-isolated-staging-stores-db-20261126';
export function assertIsolatedRuntime(env) {
  assertPlainObject(env, 'runtime env');
  const allowed = new Set(['AUTH_DB','SERVICES_DB','STORES_DB','DOCUMENTS_R2','QABS_STAGING_ENV','QABS_STAGING_AUTH_D1_UUID','QABS_STAGING_AUTH_D1_NAME','QABS_STAGING_SERVICES_D1_UUID','QABS_STAGING_STORES_D1_UUID','QABS_STAGING_STORES_D1_NAME','QABS_STAGING_DOCUMENTS_R2_BUCKET','RECOVERED_FORMATION','RECOVERED_DASHBOARD','RECOVERED_COMMERCE','ENVIRONMENT','environment','QABS_ENVIRONMENT']);
  for (const key of Object.keys(env)) if (!allowed.has(key) || FORBIDDEN_KEY.test(key)) fail(`unexpected runtime binding/key ${key}`);
  if (env.QABS_STAGING_ENV !== 'staging') fail('QABS_STAGING_ENV must be staging');
  if (env.QABS_STAGING_AUTH_D1_UUID !== EXPECTED_AUTH_UUID || env.QABS_STAGING_SERVICES_D1_UUID !== EXPECTED_AUTH_UUID || env.QABS_STAGING_AUTH_D1_NAME !== EXPECTED_AUTH_NAME) fail('auth/services D1 identity mismatch');
  if (env.QABS_STAGING_STORES_D1_NAME !== EXPECTED_STORES_NAME || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(env.QABS_STAGING_STORES_D1_UUID || '') || env.QABS_STAGING_STORES_D1_UUID === EXPECTED_AUTH_UUID || env.QABS_STAGING_STORES_D1_UUID === EXPECTED_D1_UUID) fail('stores D1 identity mismatch or not isolated');
  if (env.QABS_STAGING_DOCUMENTS_R2_BUCKET !== EXPECTED_R2_BUCKET) fail('runtime R2 bucket mismatch');
  if (!env.AUTH_DB || !env.SERVICES_DB || !env.STORES_DB || !env.DOCUMENTS_R2) fail('split D1 and documents R2 bindings are required');
  if (env.STORES_DB === env.AUTH_DB || env.STORES_DB === env.SERVICES_DB) fail('stores D1 must be separate');
  for (const key of ['RECOVERED_FORMATION','RECOVERED_DASHBOARD','RECOVERED_COMMERCE']) if (!env[key] || typeof env[key].fetch !== 'function') fail(`${key} service binding is required`);
  for (const key of ['ENVIRONMENT','environment','QABS_ENVIRONMENT']) if (key in env && env[key] !== 'staging') fail(`${key} must be staging`);
  return true;
}
