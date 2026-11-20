import {test} from 'node:test';import assert from 'node:assert/strict';
import {mkdtemp,cp,rm,readFile,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const src=join(dirname(fileURLToPath(import.meta.url)),'../../experiments/medusa-adapter');
async function fixture(fn){const tmp=await mkdtemp(join(tmpdir(),'qabs-lock-test-'));try{await cp(src,join(tmp,'adapter'),{recursive:true,filter:s=>!s.endsWith('/package-lock.json')&&!s.endsWith('/node_modules')});await fn(join(tmp,'adapter'))}finally{await rm(tmp,{recursive:true,force:true})}}
const run=dir=>spawnSync(process.execPath,[join(dir,'restore-lock.mjs')],{encoding:'utf8'});
test('restores exact snapshot and refuses to overwrite it',async()=>fixture(async dir=>{assert.equal(run(dir).status,0);let raw=await readFile(join(dir,'deps/package-lock.json'));assert.equal(createHash('sha256').update(raw).digest('hex'),'82270589d5f4e9f7683004d2660d98eeaaa27ba73e043f6fda987ce9ada7dcc0');assert.notEqual(run(dir).status,0);assert.deepEqual(await readFile(join(dir,'deps/package-lock.json')),raw)}));
test('fails closed if compressed snapshot changes',async()=>fixture(async dir=>{const f=join(dir,'lock-snapshot/lock-01.b64');let s=await readFile(f,'utf8');await writeFile(f,(s[0]==='A'?'B':'A')+s.slice(1));assert.notEqual(run(dir).status,0);await assert.rejects(readFile(join(dir,'deps/package-lock.json')))}));
test('fails closed when direct manifest differs',async()=>fixture(async dir=>{let f=join(dir,'deps/package.json');let pkg=JSON.parse(await readFile(f));pkg.dependencies.typescript='0.0.1';await writeFile(f,JSON.stringify(pkg));assert.notEqual(run(dir).status,0);await assert.rejects(readFile(join(dir,'deps/package-lock.json')))}));
