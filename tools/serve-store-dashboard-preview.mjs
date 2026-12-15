// Local-only static server for the isolated, unconnected prototype.
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const allowed=new Map([
 ['/prototypes/store-dashboard/', ['prototypes/store-dashboard/index.html','text/html; charset=utf-8']],
 ['/prototypes/store-dashboard/index.html',['prototypes/store-dashboard/index.html','text/html; charset=utf-8']],
 ['/prototypes/store-dashboard/style.css',['prototypes/store-dashboard/style.css','text/css; charset=utf-8']],
 ['/prototypes/store-dashboard/app.mjs',['prototypes/store-dashboard/app.mjs','text/javascript; charset=utf-8']],
 ['/infrastructure/cloudflare/workers/qabs-digital-portal-staging/templates-packed.mjs',['infrastructure/cloudflare/workers/qabs-digital-portal-staging/templates-packed.mjs','text/javascript; charset=utf-8']],
 ['/infrastructure/cloudflare/workers/qabs-digital-portal-staging/countries.mjs',['infrastructure/cloudflare/workers/qabs-digital-portal-staging/countries.mjs','text/javascript; charset=utf-8']],
 ['/tools/product-csv-mapping.mjs',['tools/product-csv-mapping.mjs','text/javascript; charset=utf-8']],
 ['/tools/product-csv-core.mjs',['tools/product-csv-core.mjs','text/javascript; charset=utf-8']],
 ['/third_party/papaparse-5.7.0/papaparse.min.cjs',['third_party/papaparse-5.7.0/papaparse.min.cjs','text/javascript; charset=utf-8']]
]);
http.createServer(async(req,res)=>{const item=allowed.get(new URL(req.url,'http://localhost').pathname);if(req.method!=='GET'||!item){res.writeHead(404);res.end();return}try{const bytes=await readFile(path.join(root,item[0]));res.writeHead(200,{'Content-Type':item[1],'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'"});res.end(bytes)}catch{res.writeHead(500);res.end()}}).listen(4175,'127.0.0.1',()=>console.log('http://127.0.0.1:4175/prototypes/store-dashboard/'));
