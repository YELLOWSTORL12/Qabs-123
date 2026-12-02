import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import worker, { hashPassword } from '../infrastructure/cloudflare/worker-template/src/index.mjs';

// Python's standard-library SQLite operates on a disposable local file; this is not a Cloudflare D1 test.
function sqliteDb() {
  const dir = mkdtempSync(join(tmpdir(), 'qabs-auth-test-'));
  const path = join(dir, 'test.sqlite');
  const program = `import json, sqlite3, sys
p=json.load(sys.stdin)
con=sqlite3.connect(p['path'])
con.row_factory=sqlite3.Row
if p['mode']=='script':
    con.executescript(p['sql'])
    out=None
else:
    cur=con.execute(p['sql'],p['params'])
    row=cur.fetchone() if p['mode']=='first' else None
    out=dict(row) if row else None
    con.commit()
con.close()
print(json.dumps(out))`;
  function execute(sql, params = [], mode = 'run') {
    return JSON.parse(execFileSync('python3', ['-c', program], {
      input: JSON.stringify({path,sql,params,mode}), encoding:'utf8'
    }));
  }
  execute(readFileSync(new URL('../migrations/0001_qabs_core.sql', import.meta.url), 'utf8'), [], 'script');
  return {
    execute,
    close() { rmSync(dir,{recursive:true,force:true}); },
    prepare(sql) { let params=[]; return {
      bind(...v) { params=v; return this; },
      async first() { return execute(sql,params,'first'); },
      async run() { execute(sql,params); return { success:true }; }
    }; }
  };
}
const origin = 'https://preview.example.test';
function login(email,password) { return new Request(origin + '/studio/api/auth/login', {method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({email,password})}); }

test('only verified active users can log in and existing sessions stop working if verification is removed', async () => {
  const DB = sqliteDb();
  try {
    const password = 'synthetic-strong-password-123';
    const hash = await hashPassword(password);
    const sql = 'INSERT INTO users(id,email,password_hash,status,email_verified_at,display_name,business_name,business_type) VALUES (?,?,?,?,?,?,?,?)';
    DB.execute(sql,['verified','verified@example.test',hash,'active','2026-12-01T00:00:00.000Z','Verified',null,'individual']);
    DB.execute(sql,['unverified','unverified@example.test',hash,'active',null,'Unverified',null,'individual']);
    DB.execute(sql,['pending','pending@example.test',hash,'pending',null,'Pending',null,'individual']);
    for (const id of ['verified','unverified','pending']) DB.execute('INSERT INTO user_roles(user_id,role_id) VALUES (?,?)',[id,'role_customer']);
    const env = { APP_ORIGIN:origin, DB };
    for (const email of ['unverified@example.test','pending@example.test']) {
      const response = await worker.fetch(login(email,password),env);
      assert.equal(response.status,401);
      assert.equal(response.headers.get('Set-Cookie'),null);
    }
    assert.equal(DB.execute('SELECT COUNT(*) AS n FROM sessions',[],'first').n,0);
    const response = await worker.fetch(login('verified@example.test',password),env);
    assert.equal(response.status,200);
    const cookie = response.headers.get('Set-Cookie').split(';',1)[0];
    const profile = () => worker.fetch(new Request(origin + '/studio/api/me',{headers:{Cookie:cookie}}),env);
    assert.equal((await profile()).status,200);
    DB.execute('UPDATE users SET email_verified_at=NULL WHERE id=?',['verified']);
    assert.equal((await profile()).status,401);
  } finally { DB.close(); }
});
