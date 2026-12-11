from pathlib import Path
import subprocess
src=Path('tests/guest-preview-workspace.test.mjs').read_text()
old="../infrastructure/cloudflare/worker-template/src/index.mjs"
assert src.count(old)==1
needle="  assert.equal((await send('/preview-guest/session',{method:'DELETE',cookie,site:'https://evil.test'})).status,403);"
assert src.count(needle)==1
extra="""  sqlite.prepare('UPDATE qabs_guest_preview_workspaces SET last_write_ms=0').run();
  const expanded={...store,products:[{...store.products[0],quantity:7}],orders:[{id:'77777777-7777-4777-8777-777777777777',productId:store.products[0].id,productName:store.products[0].name,quantity:1,unitPriceMinor:store.products[0].priceMinor,status:'new',createdAt:'2026-12-11T12:00:00.000Z'}]};
  const saved=await send('/preview-guest/workspace',{method:'PUT',cookie,body:{revision:1,workspace:{stores:[expanded]}}});
  assert.equal(saved.status,200);
  const recovered=await (await send('/preview-guest/workspace',{cookie})).json();
  assert.equal(recovered.workspace.stores[0].products[0].quantity,7);
  assert.equal(recovered.workspace.stores[0].orders[0].status,'new');
"""
src=src.replace(needle,extra+needle)
src=src.replace(old,"../.preview-backend/index.js")
test=Path('tests/.patched-guest-sandbox.test.mjs')
test.write_text(src)
try:
    subprocess.run(['node','--input-type=module','-e',"import {DatabaseSync} from 'node:sqlite'; new DatabaseSync(':memory:').close()"],check=True)
    subprocess.run(['node','--test',str(test)],check=True)
    subprocess.run(['python3','scripts/test-patched-store-lifecycle.py'],check=True)
finally: test.unlink(missing_ok=True)
