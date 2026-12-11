from pathlib import Path
import subprocess
source=Path('tests/store-preview-auth.integration.test.mjs').read_text()
assert source.count("../infrastructure/cloudflare/worker-template/src/index.mjs")==1
source=source.replace("../infrastructure/cloudflare/worker-template/src/index.mjs", "../.preview-backend/index.js")
marker="  db.close();"
assert source.count(marker)==1
extra="""  const path='/studio/api/services/requests/'+result.requestId;
  assert.equal((await send(path,{method:'PATCH',csrf:csrfA,body:{service_key:'company.formation'}})).status,403);
  assert.equal((await send(path,{method:'PATCH',cookie:tokenB,csrf:csrfB,body:{status:'submitted'}})).status,404);
  assert.equal((await send(path,{method:'PATCH',csrf:csrfA,body:{status:'submitted'}})).status,200);
  assert.equal((await send(path,{method:'PATCH',csrf:csrfA,body:{status:'draft'}})).status,409);
  assert.equal((await send(path,{method:'PATCH',csrf:csrfA,body:{payload:{name:'tampered'}}})).status,409);
  db.prepare("UPDATE service_requests SET status='in_review' WHERE id=?").run(result.requestId);
  assert.equal((await send(path,{method:'PATCH',csrf:csrfA,body:{status:'submitted'}})).status,409);
  const stored=db.prepare('SELECT status,payload_json FROM service_requests WHERE id=?').get(result.requestId);
  assert.equal(stored.status,'in_review'); assert.equal(JSON.parse(stored.payload_json).name,'متجر تجريبي');
"""
source=source.replace(marker,extra+marker)
test=Path('tests/.patched-live-lifecycle.test.mjs')
test.write_text(source)
try:
    subprocess.run(['node','--input-type=module','-e',"import {DatabaseSync} from 'node:sqlite'; new DatabaseSync(':memory:').close()"],check=True)
    subprocess.run(['node','--test',str(test)],check=True)
finally: test.unlink(missing_ok=True)
