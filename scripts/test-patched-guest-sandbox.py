from pathlib import Path
import subprocess
src=Path('tests/guest-preview-workspace.test.mjs').read_text()
old="../infrastructure/cloudflare/worker-template/src/index.mjs"
assert src.count(old)==1
src=src.replace(old,"../.preview-backend/index.js")
test=Path('tests/.patched-guest-sandbox.test.mjs')
test.write_text(src)
try:
    subprocess.run(['node','--input-type=module','-e',"import {DatabaseSync} from 'node:sqlite'; new DatabaseSync(':memory:').close()"],check=True)
    subprocess.run(['node','--test',str(test)],check=True)
    subprocess.run(['python3','scripts/test-patched-store-lifecycle.py'],check=True)
finally: test.unlink(missing_ok=True)
