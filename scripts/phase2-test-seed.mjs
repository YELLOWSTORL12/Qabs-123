#!/usr/bin/env node
import { createHash, pbkdf2Sync, randomBytes, randomUUID } from 'node:crypto';
import { chmodSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const DATABASE_NAME = 'qabs-services-phase2-test-20261124';
const DATABASE_ID = 'e1e71a81-32d6-43fb-9259-9fcaceeeda5f';
const ITERATIONS = 100000;
const ACCOUNT_ID = process.env.CLOUDFLARE_ACCOUNT_ID;
const API_TOKEN = process.env.CLOUDFLARE_API_TOKEN;
const AGE_RECIPIENT = process.env.AGE_RECIPIENT;
const ENCRYPTED_OUTPUT = resolve(process.env.QABS_PHASE2_ENCRYPTED_FILE || '/tmp/qabs-phase2-credentials.json.age');
const EMAILS = [
  ['client-1', 'phase2-client-1@qabs-test.invalid', 'client'],
  ['client-2', 'phase2-client-2@qabs-test.invalid', 'client'],
  ['staff-1', 'phase2-staff-1@qabs-test.invalid', 'client'],
  ['staff-2', 'phase2-staff-2@qabs-test.invalid', 'client'],
  ['admin', 'phase2-admin@qabs-test.invalid', 'admin'],
];

function stop(message) { throw new Error(message); }
if (!ACCOUNT_ID || !/^[a-f0-9]{32}$/i.test(ACCOUNT_ID)) stop('Missing or invalid CLOUDFLARE_ACCOUNT_ID.');
if (!API_TOKEN || API_TOKEN.length < 20) stop('Missing CLOUDFLARE_API_TOKEN.');
if (!/^age1[0-9a-z]{50,}$/i.test(AGE_RECIPIENT || '')) stop('AGE_RECIPIENT must be a valid age public recipient.');
if (process.env.GITHUB_REF !== 'refs/heads/feat/phase2-services-integrations-isolated-20261124') stop('Refusing to seed outside the fixed Phase 2 branch.');

async function api(method, path, body) {
  const response = await fetch('https://api.cloudflare.com/client/v4' + path, {
    method,
    headers: { Authorization: 'Bearer ' + API_TOKEN, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || payload?.success !== true) stop('Cloudflare D1 API request failed; response details suppressed.');
  return payload.result;
}
async function query(sql, params = []) {
  const result = await api('POST', `/accounts/${ACCOUNT_ID}/d1/database/${DATABASE_ID}/query`, { sql, params });
  if (!Array.isArray(result) || result.length !== 1 || result[0]?.success !== true) stop('D1 statement failed; response details suppressed.');
  return result[0].results || [];
}

const database = await api('GET', `/accounts/${ACCOUNT_ID}/d1/database/${DATABASE_ID}`);
if (database?.name !== DATABASE_NAME || database?.uuid !== DATABASE_ID) stop('D1 database identity mismatch; no writes attempted.');

const before = await query(`SELECT
 (SELECT COUNT(*) FROM users) AS users,
 (SELECT COUNT(*) FROM project_workspaces) AS workspaces,
 (SELECT COUNT(*) FROM project_memberships) AS memberships,
 (SELECT COUNT(*) FROM qs_team) AS team_memberships,
 (SELECT COUNT(*) FROM qs_team_permissions) AS permissions,
 (SELECT COUNT(*) FROM sessions) AS sessions`);
const initial = before[0];
if (!initial || Object.values(initial).some(v => Number(v) !== 0)) stop('D1 is not empty; refusing to seed or overwrite existing test data.');

const accounts = EMAILS.map(([key, email, role]) => {
  const password = randomBytes(32).toString('base64url');
  const salt = randomBytes(16).toString('hex');
  const passwordHash = pbkdf2Sync(password, Buffer.from(salt, 'hex'), ITERATIONS, 32, 'sha256').toString('hex');
  return { key, email, role, id: randomUUID(), password, salt, passwordHash };
});
const workspaceId = randomUUID();
const createdAt = new Date().toISOString();
const handoff = {
  purpose: 'QABS Phase 2 isolated synthetic test accounts',
  database: DATABASE_NAME,
  database_id: DATABASE_ID,
  workspace_id: workspaceId,
  password_scheme: 'PBKDF2-HMAC-SHA256; 100000 iterations; 16-byte random salt; 32-byte derived key',
  accounts: accounts.map(({ key, email, role, password }) => ({ key, email, role, password })),
  note: 'Private test credentials. Decrypt only with the matching offline age identity.',
};
mkdirSync(dirname(ENCRYPTED_OUTPUT), { recursive: true });
const encrypted = spawnSync('age', ['--encrypt', '--recipient', AGE_RECIPIENT, '--output', ENCRYPTED_OUTPUT], {
  input: Buffer.from(JSON.stringify(handoff, null, 2) + '\n'),
  stdio: ['pipe', 'ignore', 'ignore'],
});
if (encrypted.error || encrypted.status !== 0) stop('age encryption failed; no D1 writes attempted.');
chmodSync(ENCRYPTED_OUTPUT, 0o600);

const userSql = 'INSERT INTO users(id,email,password_hash,salt,iterations,role,email_verified,created_at) VALUES ' +
  accounts.map(() => '(?,?,?,?,?,?,1,?)').join(',');
const userParams = accounts.flatMap(a => [a.id, a.email, a.passwordHash, a.salt, ITERATIONS, a.role, createdAt]);
await query(userSql, userParams);
await query('INSERT INTO project_workspaces(id,personal_owner_id,name,created_at) VALUES(?,?,?,?)',
  [workspaceId, accounts[0].id, 'QABS Phase 2 Isolated Test Workspace', createdAt]);
await query("INSERT INTO project_memberships(workspace_id,user_id,display_name,role,status) VALUES(?,?,?,'owner','active')",
  [workspaceId, accounts[0].id, 'Test Client 1']);
for (const [index, account] of accounts.slice(2, 4).entries()) {
  await query('INSERT INTO qs_team(workspace_id,user_id,granted_by,created_at) VALUES(?,?,?,?)',
    [workspaceId, account.id, accounts[4].id, createdAt]);
}

const verified = await query(`SELECT
 (SELECT COUNT(*) FROM users) AS users,
 (SELECT COUNT(*) FROM users WHERE role='client') AS clients,
 (SELECT COUNT(*) FROM users WHERE role='admin') AS admins,
 (SELECT COUNT(*) FROM project_workspaces) AS workspaces,
 (SELECT COUNT(*) FROM project_memberships) AS memberships,
 (SELECT COUNT(*) FROM qs_team) AS team_memberships,
 (SELECT COUNT(*) FROM qs_team_permissions) AS permissions,
 (SELECT COUNT(*) FROM sessions) AS sessions,
 (SELECT COUNT(*) FROM users WHERE email IN (?,?,?,?,?)) AS expected_accounts`, EMAILS.map(x => x[1]));
const counts = verified[0];
const expected = { users: 5, clients: 4, admins: 1, workspaces: 1, memberships: 1, team_memberships: 2, permissions: 0, sessions: 0, expected_accounts: 5 };
for (const [key, value] of Object.entries(expected)) if (Number(counts?.[key]) !== value) stop('Post-seed verification failed; preserve the encrypted handoff and inspect D1 before any retry.');

console.log(JSON.stringify({
  status: 'seeded_and_verified',
  database: DATABASE_NAME,
  database_id: DATABASE_ID,
  counts: Object.fromEntries(Object.entries(expected).map(([k]) => [k, Number(counts[k])])),
  encrypted_handoff: ENCRYPTED_OUTPUT,
  review_permissions_granted: false,
}));
