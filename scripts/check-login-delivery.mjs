// Read-only smoke check. No cookies, credentials, response bodies, or account data are printed.
// Usage: node scripts/check-login-delivery.mjs https://portal.qabs1.store
import { pathToFileURL } from 'node:url';

export async function checkLoginDelivery(origin, fetchImpl = fetch) {
  const base = new URL(origin);
  if (base.protocol !== 'https:' || base.username || base.password || base.pathname !== '/' || base.search || base.hash) throw new Error('An HTTPS origin without credentials or path is required');
  const problems = [];
  const checks = [];
  async function read(path) {
    const response = await fetchImpl(new URL(path, base).href, {method:'GET',credentials:'omit',redirect:'manual',headers:{Accept:'*/*'}});
    const type=(response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    checks.push({path,status:response.status,type});
    return {response,type};
  }
  const document = await read('/login');
  if (!document.response.ok || document.type !== 'text/html') problems.push('login_document_unavailable');
  else {
    const html=await document.response.text();
    const assets=new Set();
    for (const tag of html.matchAll(/<(?:script|link)\b[^>]*>/gi)) {
      const attr=tag[0].match(/\b(?:src|href)\s*=\s*(["'])(.*?)\1/i);
      if (!attr) continue;
      const url=new URL(attr[2],base);
      if (!/\.(?:m?js|css)$/i.test(url.pathname)) continue;
      if (url.origin !== base.origin) {problems.push('external_asset_not_checked');continue;}
      assets.add(url.pathname+url.search);
    }
    if (![...assets].some(x=>/\.m?js(?:\?|$)/i.test(x))) problems.push('login_script_missing');
    for (const asset of assets) {
      const result=await read(asset);
      const isCss=/\.css(?:\?|$)/i.test(asset);
      const validType=isCss ? result.type === 'text/css' : ['text/javascript','application/javascript','application/x-javascript'].includes(result.type);
      if (!result.response.ok || !validType) problems.push(`asset_invalid:${asset}`);
    }
  }
  for (const path of ['/workspace/api/health','/api/auth/session']) {
    const result=await read(path);
    const allowedStatus = result.response.ok || (path === '/api/auth/session' && result.response.status === 401);
    if (!allowedStatus || result.type !== 'application/json') problems.push(`api_invalid:${path}`);
  }
  return {checks,problems};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (!process.argv[2]) throw new Error('Provide the exact HTTPS origin to check');
    const result=await checkLoginDelivery(process.argv[2]);
    for (const item of result.checks) console.log(`${item.status} ${item.type || '(missing content-type)'} ${item.path}`);
    for (const issue of result.problems) console.error(`FAIL ${issue}`);
    if (!result.problems.length) console.log('PASS login delivery smoke check');
    process.exitCode=result.problems.length?1:0;
  } catch (error) { console.error(`Check failed: ${error.message}`);process.exitCode=1; }
}
