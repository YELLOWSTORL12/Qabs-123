import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';

test('preview serves built assets and routes API and partnerships to separate isolated staging Workers',async()=>{
  const out=mkdtempSync(path.join(tmpdir(),'qabs-preview-test-'));
  try {
    const sha='0123456789abcdef0123456789abcdef01234567';
    execFileSync(process.execPath,['scripts/build-preview-worker.mjs','dist',out],{env:{...process.env,QABS_COMMIT_SHA:sha}});
    const manifest=JSON.parse(readFileSync(path.join(out,'manifest.json'),'utf8'));
    const worker=(await import(pathToFileURL(path.join(out,'worker.mjs')).href)).default;
    const env={
      API:{async fetch(request){
        const pathname=new URL(request.url).pathname;
        if(pathname==='/health'||pathname==='/diagnostic') return Response.json({status:'ok',environment:'staging'});
        if(pathname==='/api/auth/me') return Response.json({user:null});
        return Response.json({error:'AUTH_REQUIRED'},{status:401});
      }},
      PARTNERSHIPS:{async fetch(request){
        const pathname=new URL(request.url).pathname;
        if(pathname==='/partnerships'||pathname.startsWith('/partnerships/')) return new Response('partnership route reached');
        return new Response('not found',{status:404});
      }}
    };
    for(const [url,expected] of Object.entries(manifest.assets)){
      const res=await worker.fetch(new Request('https://preview.example'+url),env);
      assert.equal(res.status,200);assert.equal(res.headers.get('x-qabs-source-commit'),sha);
      assert.equal(createHash('sha256').update(Buffer.from(await res.arrayBuffer())).digest('hex'),expected.sha256);
    }
    assert.equal((await worker.fetch(new Request('https://preview.example/api/auth/me'),env)).status,200);
    const partnershipPage = await worker.fetch(new Request('https://preview.example/partnerships'),env);
    assert.equal(partnershipPage.status,200);
    assert.match(await partnershipPage.text(),/partnership route reached/);
    const partnershipAdmin = await worker.fetch(new Request('https://preview.example/partnerships/admin'),env);
    assert.equal(partnershipAdmin.status,200);
    assert.match(await partnershipAdmin.text(),/partnership route reached/);\n    const partnershipLogin = await worker.fetch(new Request('https://preview.example/partnerships/login'),env);\n    assert.equal(partnershipLogin.status,200);\n    assert.match(await partnershipLogin.text(),/partnership route reached/);
    assert.equal((await worker.fetch(new Request('https://preview.example/api/platform/partnership-applications'),env)).status,401);
    assert.equal((await worker.fetch(new Request('https://preview.example/api/platform/me'),env)).status,401);
    assert.equal((await worker.fetch(new Request('https://preview.example/health'),env)).status,200);
    assert.equal((await worker.fetch(new Request('https://preview.example/private-document.pdf'),env)).status,404);
    assert.equal((await worker.fetch(new Request('https://preview.example/',{method:'POST'}),env)).status,405);
  } finally {rmSync(out,{recursive:true,force:true})}
});
