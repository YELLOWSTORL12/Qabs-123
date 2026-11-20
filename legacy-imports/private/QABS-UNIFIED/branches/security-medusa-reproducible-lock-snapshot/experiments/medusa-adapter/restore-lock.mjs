// Reconstitute the reviewed synthetic lock snapshot; no install or network access.
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {gunzipSync} from 'node:zlib';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
const base=dirname(fileURLToPath(import.meta.url));
const expected='82270589d5f4e9f7683004d2660d98eeaaa27ba73e043f6fda987ce9ada7dcc0';
try {
  const chunks=[];for(let i=1;i<=4;i++) chunks.push((await readFile(join(base,'lock-snapshot',`lock-0${i}.b64`),'utf8')).trim());
  const encoded=chunks.join('');if(encoded.length>300000||!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded))throw new Error('Invalid snapshot encoding');
  const raw=gunzipSync(Buffer.from(encoded,'base64'),{maxOutputLength:2_000_000});
  if(createHash('sha256').update(raw).digest('hex')!==expected)throw new Error('Lock snapshot digest mismatch');
  const lock=JSON.parse(raw),pkg=JSON.parse(await readFile(join(base,'deps/package.json'),'utf8'));
  if(lock.lockfileVersion!==3||JSON.stringify(lock.packages?.['']?.dependencies)!==JSON.stringify(pkg.dependencies))throw new Error('Lock and direct manifest disagree');
  await writeFile(join(base,'deps/package-lock.json'),raw,{flag:'wx',mode:0o600});
  console.log(`Restored synthetic package-lock.json; sha256 ${expected}`);
} catch(e) {console.error('Lock restoration failed:',e.message);process.exitCode=1}
