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
    out=([dict(r) for r in cur.fetchall()] if p['mode']=='all' else (dict(row) if row else None))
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
      async run() { execute(sql,params); return { success:true }; },
      async all() { return { results: execute(sql,params,'all') }; }
    }; }
  };
}
const origin = 'https://preview.example.test';
function login(email,password) { return new Request(origin + '/studio/api/auth/login', {method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({email,password})}); }


test('store drafts are owner scoped, require CSRF, and cannot be reviewed by customers', async () => {
  const DB = sqliteDb();
  try {
    const password='synthetic-strong-password-123';
    const hash=await hashPassword(password);
    for (const id of ['alice','bob']) {
      DB.execute('INSERT INTO users(id,email,password_hash,status,email_verified_at,display_name,business_type) VALUES (?,?,?,?,?,?,?)', [id,`${id}@example.test`,hash,'active','2026-12-01T00:00:00.000Z',id,'individual']);
      DB.execute('INSERT INTO user_roles(user_id,role_id) VALUES (?,?)',[id,'role_customer']);
    }
    const env={APP_ORIGIN:origin,DB};
    async function user(id) {
      const response=await worker.fetch(login(`${id}@example.test`,password),env);
      assert.equal(response.status,200);
      const cookie=response.headers.get('Set-Cookie').split(';',1)[0];
      const me=await worker.fetch(new Request(origin+'/studio/api/me',{headers:{Cookie:cookie}}),env);
      return {cookie,csrf:(await me.json()).csrfToken};
    }
    const alice=await user('alice');
    const bob=await user('bob');
    async function request(path, who, {method='GET', body, csrf=true, requestOrigin=origin}={}) {
      const headers={Cookie:who.cookie,Origin:requestOrigin};
      if(csrf) headers['X-CSRF-Token']=who.csrf;
      if(body) headers['Content-Type']='application/json';
      return worker.fetch(new Request(origin+'/studio/api'+path,{method,headers,body:body?JSON.stringify(body):undefined}),env);
    }
    const create=await request('/store-drafts',alice,{method:'POST',body:{name:'Synthetic store'}});
    assert.equal(create.status,201);
    const id=(await create.json()).store.id;
    const bobList=await request('/store-drafts',bob);
    assert.deepEqual((await bobList.json()).stores,[]);
    assert.equal((await request(`/store-drafts/${id}`,bob,{method:'PATCH',body:{name:'Unauthorized'}})).status,404);
    assert.equal((await request(`/store-drafts/${id}/submit`,bob,{method:'POST'})).status,404);
    assert.equal((await request(`/store-drafts/${id}`,alice,{method:'PATCH',body:{name:'Unauthorized'},csrf:false})).status,403);
    assert.equal((await request(`/store-drafts/${id}/submit`,alice,{method:'POST',requestOrigin:'https://attacker.example'})).status,403);
    assert.equal((await request('/admin/store-reviews',bob)).status,403);
    let row=DB.execute('SELECT owner_user_id,name,status FROM stores WHERE id=?',[id],'first');
    assert.deepEqual(row,{owner_user_id:'alice',name:'Synthetic store',status:'draft'});
    const submitted=await request(`/store-drafts/${id}/submit`,alice,{method:'POST'});
    assert.equal(submitted.status,200);
    assert.equal((await submitted.json()).store.status,'submitted');
    assert.equal((await request(`/store-drafts/${id}/submit`,alice,{method:'POST'})).status,404);
    row=DB.execute('SELECT owner_user_id,name,status FROM stores WHERE id=?',[id],'first');
    assert.deepEqual(row,{owner_user_id:'alice',name:'Synthetic store',status:'submitted'});
  } finally { DB.close(); }
});
