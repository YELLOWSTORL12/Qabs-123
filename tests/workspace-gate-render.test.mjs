import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { mkdtemp, rm } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

test('dashboard components remain unrendered without an authenticated session', async () => {
  const dir = await mkdtemp(resolve('.workspace-gate-test-'));
  const outfile=join(dir,'app.mjs');
  try {
    await build({ entryPoints:['src/App.tsx'], outfile, bundle:true, platform:'node', format:'esm', external:['react'], plugins:[{name:'test-stubs',setup(build){
      build.onResolve({filter:/^\.\/context\/AppContext\.tsx$/},()=>({path:'app-context',namespace:'stub'}));
      build.onResolve({filter:/^\.\/context\/CustomizerContext\.tsx$/},()=>({path:'customizer',namespace:'stub'}));
      build.onResolve({filter:/^\.\/components\/[^/]+\.tsx$/},args=>({path:args.path.split('/').pop().replace('.tsx',''),namespace:'stub'}));
      build.onResolve({filter:/^lucide-react$/},()=>({path:'icons',namespace:'stub'}));
      build.onLoad({filter:/.*/,namespace:'stub'},args=>{
        if(args.path==='app-context') return {contents:"import React from 'react'; export const AppProvider=({children})=>children; export const useApp=()=>globalThis.__qabsTestContext;",loader:'js'};
        if(args.path==='customizer') return {contents:"export const CustomizerProvider=({children})=>children;",loader:'js'};
        if(args.path==='icons') return {contents:"export const CheckCircle=()=>null;",loader:'js'};
        return {contents:`import React from 'react'; export const ${args.path}=()=>React.createElement('i',{'data-component':'${args.path}'});`,loader:'js'};
      });
    }}],logLevel:'silent'});
    const {default:App}=await import(pathToFileURL(outfile));
    globalThis.window={location:{hash:'#/workspace/stores',pathname:'/',reload(){}},history:{},innerWidth:1200};
    const render=(authState)=>{ globalThis.__qabsTestContext={mode:'portal',authState,language:'ar',workspaceStorageBlocked:false,toastMessage:null,setMode(){},setAuthMode(){},setAuthModalOpen(){}};return renderToString(React.createElement(App)); };
    const guest=render('guest'); assert.match(guest,/أنشئ حسابًا أو سجّل الدخول/); assert.doesNotMatch(guest,/data-component="(?:PortalView|WorkspaceNav)"/);
    const pending=render('checking'); assert.match(pending,/التحقق من الجلسة/); assert.doesNotMatch(pending,/data-component="(?:PortalView|WorkspaceNav)"/);
    const unavailable=render('unavailable'); assert.match(unavailable,/تعذّر التحقق/); assert.doesNotMatch(unavailable,/data-component="(?:PortalView|WorkspaceNav)"/);
    const authenticated=render('authenticated'); assert.match(authenticated,/data-component="PortalView"/); assert.match(authenticated,/data-component="WorkspaceNav"/);
    window.location.hostname='qabs-portal-ui-preview-20261204.httpsstagingqabs1store.workers.dev';
    const demo=render('guest');assert.match(demo,/data-component="PreviewWorkspaceView"/);assert.match(demo,/data-component="PreviewWorkspaceNav"/);assert.doesNotMatch(demo,/data-component="(?:PortalView|ServerCommerceView|OperationsView|AdminView|LocalBackupButton)"/);
    window.location.hostname='portal.qabs1.store';const productionGuest=render('guest');assert.doesNotMatch(productionGuest,/data-component="(?:PreviewWorkspaceView|WorkspaceNav|PortalView)"/);

  } finally { delete globalThis.window; delete globalThis.__qabsTestContext; await rm(dir,{recursive:true,force:true}); }
});
