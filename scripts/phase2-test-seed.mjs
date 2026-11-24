#!/usr/bin/env node
import { createHash, pbkdf2Sync, randomBytes, randomUUID } from 'node:crypto';
import { closeSync, existsSync, openSync, writeFileSync, chmodSync } from 'node:fs';
import { resolve } from 'node:path';

const DATABASE_NAME = 'qabs-services-phase2-test-20261124';
const DATABASE_ID = 'e1e71a81-32d6-43fb-9259-9fcaceeeda5f';
const ITERATIONS = 100000;
const ACCOUNT_ID = process.env.CLOUDFLARE_ACCOUNT_ID;
const API_TOKEN = process.env.CLOUDFLARE_API_TOKEN;
const outputPath = resolve(process.env.QABS_PHASE2_CREDENTIALS_FILE || '.qabs-phase2-test-credentials.json');
if (!ACCOUNT_ID || !/^[a-f0-9]{32}$/i.test(ACCOUNT_ID) || !API_TOKEN) {
  throw new Error('Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN in the environment.');
}
if (existsSync(outputPath)) throw new Error('Credentials output already exists; refusing to overwrite it.');
// Reserve the private output file before touching the database.
const fd = openSync(outputPath, 'wx', 0o600);
closeSync(fd);

async function api(method, path, body) {
  const response = await fetch('https://api.cloudflare.com/client/v4' + path, {
    method,
    headers: { Authorization: 'Bearer ' + API_TOKEN, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const data = await response.json();
  if (!response.ok || data.success !== true) throw new Error('Cloudflare API request failed (' + response.status + '); details intentionally suppressed.');
  return data.result;
}
const db = await api('GET', `/accounts/${ACCOUNT_ID}/d1/database/${DATABASE_ID}`);
if (db.name !== DATABASE_NAME) throw new Error('D1 identity mismatch; no seed was written.');
const people = [
  ['client-1', 'phase2-client-1@qabs-test.invalid', 'client'],
  ['client-2', 'phase2-client-2@qabs-test.invalid', 'client'],
  ['staff-1', 'phase2-staff-1@qabs-test.invalid', 'client'],
  ['staff-2', 'phase2-staff-2@qabs-test.invalid', 'client'],
  ['admin', 'phase2-admin@qabs-test.invalid', 'admin'],
].map(([key, email, role]) => {
  const password = randomBytes(32).toString('base64url');
  const salt = randomBytes(16);
  const id = randomUUID();
  const passwordHash = pbkdf2Sync(password, salt, ITERATIONS, 32, 'sha256').toString('hex');
  return { key, email, role, id, password, salt: salt.toString('hex'), passwordHash };
});
const workspaceId = randomUUID();
const now = new Date().toISOString();
const emails = people.map(p => p.email);
const preflight = await api('POST', `/accounts/${ACCOUNT_ID}/d1/database/${DATABASE_ID}/query`, {
  sql: 'SELECT email FROM users WHERE email IN (?,?,?,?,?)',
  params: emails,
});
if (preflight[0]?.results?.length) throw new Error('One or more synthetic identities already exist; refusing partial or duplicate seeding.');
const batch = [
  ...people.map(p => ({ sql: 'INSERT INTO users(id,email,password_hash,salt,iterations,role,email_verified,created_at) VALUES(?,?,?,?,?,?,1,?)', params: [p.id,p.email,p.passwordHash,p.salt,String(ITERATIONS),p.role,now] })),
  { sql: 'INSERT INTO project_workspaces(id,personal_owner_id,name,created_at) VALUES(?,?,?,?)', params: [workspaceId,people[0].id,'QABS Phase 2 Isolated Test Workspace',now] },
  { sql: "INSERT INTO project_memberships(workspace_id,user_id,display_name,role,status) VALUES(?,?,?,'owner','active')", params: [workspaceId,people[0].id,'Test Client 1'] },
  ...people.slice(2,4).map((p,i) => ({ sql: 'INSERT INTO qs_team(workspace_id,user_id,granted_by,created_at) VALUES(?,?,?,?)', params: [workspaceId,p.id,people[4].id,now] })),
];
await api('POST', `/accounts/${ACCOUNT_ID}/d1/database/${DATABASE_ID}/query`, { batch });
const credentials = {
  purpose: 'Synthetic QABS Phase 2 isolated test accounts',
  database: DATABASE_NAME,
  workspace_id: workspaceId,
  password_scheme: 'PBKDF2-HMAC-SHA256; 100000 iterations; 16-byte random salt; 32-byte output',
  accounts: people.map(({key,email,role,password}) => ({key,email,role,password})),
  note: 'Keep this file private. Do not commit or paste it into logs.',
};
try {
  writeFileSync(outputPath, JSON.stringify(credentials, null, 2) + '\n', { mode: 0o600, flag: 'w' });
  chmodSync(outputPath, 0o600);
} catch {
  throw new Error('Seed completed, but secure credential-file write failed. Do not rerun blindly; inspect D1 and recover credentials through the controlled reset procedure.');
}
console.log('Seeded 5 synthetic accounts and one isolated workspace. Credentials saved to the mode-0600 local file: ' + outputPath);
