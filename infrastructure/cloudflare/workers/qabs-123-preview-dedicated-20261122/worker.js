const FRONTEND_ORIGIN = "https://a4825d11.qabs-workspace-reference-preview.pages.dev";
const PARTNERSHIPS_ORIGIN = "https://qabs-partnerships-preview-20261113.qabs1store.workers.dev";
const LOGIN_BRIDGE = `<script id="qabs-portal-login-bridge">
(function(){
 if(window.__QABS_PORTAL_LOGIN_BRIDGE__) return;
 window.__QABS_PORTAL_LOGIN_BRIDGE__ = true;
 var destination = "https://portal.qabs1.store/login?portal=workspace#/stores";
 function isPortalLogin(el){
  if(!el || !el.closest) return false;
  var control=el.closest('button,a,[role="button"]');
  if(!control) return false;
  var label=((control.getAttribute('aria-label')||'')+' '+(control.getAttribute('title')||'')+' '+(control.innerText||control.textContent||'')).replace(/\s+/g,' ').trim();
  if(/المالك|owner|super.?admin/i.test(label)) return false;
  return /تسجيل الدخول|حسابي|مساحة العمل|sign in|log in|my account|workspace/i.test(label);
 }
 document.addEventListener('click',function(event){
  if(!isPortalLogin(event.target)) return;
  event.preventDefault();
  event.stopPropagation();
  if(event.stopImmediatePropagation) event.stopImmediatePropagation();
  window.location.assign(destination);
 },true);
})();
</script>`;

const LOGIN_GATE_OLD = "let F=M?.registration===!0&&M?.emailVerification===!0&&M?.passwordRecovery===!0,ue=t===`connected`&&F&&!le";
const LOGIN_GATE_NEW = "let F=M?.registration===!0&&M?.emailVerification===!0&&M?.passwordRecovery===!0,ue=t===`connected`&&(!le&&(s===`login`||F))";
const STORES_NAV_PATCH = `
;(()=> {
 document.documentElement.dataset.qabsStoresNavGuard = "v4";
 const legacyViews = new Map([
  ["/projects", "projects"],
  ["/stores", "stores"],
  ["/formation", "formation"]
 ]);
 document.addEventListener("click", async function(event) {
  const link = event.target && event.target.closest ? event.target.closest("#consoleNav a[href^='#/']") : null;
  if (!link) return;
  const href = link.getAttribute("href") || "";
  const path = href.split("?")[0].slice(1);
  const view = legacyViews.get(path);
  if (!view) return;
  const button = document.querySelector('[data-view="' + view + '"]');
  if (!button) return;
  event.preventDefault();
  link.dataset.qabsNavHandled = "true";
  try {
   const response = await fetch("/workspace/api/me", {credentials:"same-origin",headers:{Accept:"application/json"}});
   if (!response.ok) {
    window.location.assign("/login?portal=workspace");
    return;
   }
   const user = await response.json();
   if (!user || !user.id) {
    window.location.assign("/login?portal=workspace");
    return;
   }
   if (window.location.hash !== href) window.location.hash = href;
   button.click();
  } catch (_) {
   window.location.assign("/login?portal=workspace");
  }
 }, true);
})();
`;
const DASHBOARD_REORDER = `
;(()=>{
 const order=["home","formation","stores","projects","templates","builder","cloud","integrations","domains","credits","notifications","settings","admin"];
 const rank=new Map(order.map((key,index)=>[key,index]));
 const apply=()=>{
  const nav=document.querySelector("#mainSidebar .nav");
  if(!nav)return false;
  const groups=[];let group=null;
  for(const node of Array.from(nav.children)){
   if(node.matches&&node.matches("button[data-view]")){group={key:node.dataset.view,nodes:[]};groups.push(group)}
   if(!group){groups.push({key:"home",nodes:[node]})}else group.nodes.push(node);
  }
  groups.sort((a,b)=>(rank.get(a.key)??999)-(rank.get(b.key)??999));
  for(const item of groups)for(const node of item.nodes)nav.append(node);
  const home=document.querySelector("#home");
  if(home){
   for(const selector of [".welcome",".stats",".columns",".hero"]){const block=home.querySelector(":scope > "+selector);if(block)home.append(block)}
   home.dataset.qabsHomeReordered="summary-first-v1";
  }
  nav.dataset.qabsReordered="studio-priority-v2";
  return true;
 };
 if(!apply()){const root=document.querySelector("#mainSidebar");if(root){const observer=new MutationObserver(()=>{if(apply())observer.disconnect()});observer.observe(root,{childList:true,subtree:true})}}
 window.addEventListener("hashchange",apply);
})();
`;

async function portalApi(request, env) {
 const url = new URL(request.url);
 if (url.pathname === "/api/health") return Response.json({ status: "ok", environment: "isolated-preview", worker: "qabs-recovered-dashboard-staging-20261110", api: "isolated", payments: false }, { headers: { "cache-control": "no-store", "x-content-type-options": "nosniff" } });
 if (url.pathname === "/api/auth/session") {
  const target = new URL(request.url);
  target.pathname = "/workspace/api/me";
  const upstream = await env.API.fetch(new Request(target.toString(), request));
  if (!upstream.ok) {
   if (upstream.status === 401) return Response.json({ authenticated: false, user: null, csrfToken: null }, { status: 200, headers: { "cache-control": "no-store", "x-content-type-options": "nosniff" } });
   return upstream;
  }
  const data = await upstream.json();
  const headers = new Headers(upstream.headers);
  headers.delete("content-length");
  headers.set("content-type", "application/json; charset=utf-8");
  return new Response(JSON.stringify({ authenticated: true, user: { id: data.id, email: data.email, role: data.role, emailVerified: data.emailVerified }, csrfToken: data.csrf }), { status: upstream.status, headers });
 }
 if (url.pathname === "/api/workspace/bootstrap") {
  const target = new URL(request.url);
  target.pathname = "/workspace/api/me";
  const upstream = await env.API.fetch(new Request(target.toString(), request));
  if (!upstream.ok) return upstream;
  const data = await upstream.json();
  const empty = { documents: [], products: [], orders: [], stores: [], companies: [], serviceRequests: [], categories: [], teamMembers: [], customers: [], discounts: [], shippingZones: [], storePages: [], backups: [], subscription: null, subscriptionHistory: [], invoices: [], creditLedger: [], notifications: [], tickets: [], auditLogs: [] };
  return Response.json({ ...empty, user: { id: data.id, name: data.email, email: data.email, role: data.role, emailVerified: data.emailVerified } }, { headers: { "cache-control": "no-store", "x-content-type-options": "nosniff" } });
 }
 const aliases = { "/api/auth/forgot-password": "/api/auth/password/forgot", "/api/auth/reset-password": "/api/auth/password/reset" };
 const targetPath = aliases[url.pathname];
 if (targetPath) {
  const target = new URL(request.url);
  target.pathname = "/workspace" + targetPath;
  const headers = new Headers(request.headers);
  let body;
  if (request.method !== "GET" && request.method !== "HEAD") {
   const payload = await request.clone().json().catch(() => ({}));
   body = JSON.stringify(url.pathname === "/api/auth/reset-password" ? { token: payload.token, password: payload.newPassword } : payload);
   headers.set("content-type", "application/json");
  }
  return env.API.fetch(new Request(target.toString(), { method: request.method, headers, body }));
 }
 const target = new URL(request.url);
 target.pathname = "/workspace" + url.pathname;
 return env.API.fetch(new Request(target.toString(), request));
}

async function previewStudioFetch(request, env, targetPath, useUnifiedApi = false) {
  const incomingOrigin = request.headers.get("Origin");
  if (!["GET", "HEAD"].includes(request.method) && incomingOrigin !== "https://preview.qabs1.store") {
    return new Response("Origin rejected", {status: 403, headers: {"cache-control":"no-store"}});
  }
  const target = new URL(request.url);
  target.protocol = "https:";
  target.hostname = useUnifiedApi ? "qabs-unified-workspace-staging-v2.qabs1store.workers.dev" : "portal.qabs1.store";
  target.port = "";
  if (targetPath) target.pathname = targetPath;
  else target.pathname = target.pathname.replace(/^\/studio(?=\/|$)/, "/workspace");
  const baseRequest = new Request(target.toString(), request);
  const headers = new Headers(baseRequest.headers);
  if (!["GET", "HEAD"].includes(request.method)) {
    headers.set("Origin", useUnifiedApi ? "https://portal.qabs1.store" : "https://preview.qabs1.store");
  }
  const outbound = new Request(baseRequest, {headers, redirect: "manual"});
  return useUnifiedApi ? fetch(outbound) : env.DIRECT_API.fetch(outbound);
}

function previewWorkspaceResponse(response) {
  const headers = new Headers(response.headers);
  const policy = headers.get("content-security-policy");
  // The workspace UI sets element.style values at runtime. Permit style attributes
  // in preview only while keeping script-src and style-src (style blocks) strict.
  if (policy && !/style-src-attr\s/i.test(policy)) {
    headers.set("content-security-policy", policy + "; style-src-attr 'unsafe-inline'");
  }
  return new Response(response.body, {status: response.status, statusText: response.statusText, headers});
}

export default {
 async fetch(request, env) {
  const url = new URL(request.url);
  // Studio is the canonical authentication entry point. Keep the existing
  // public preview available elsewhere, but route auth and Studio assets to
  // the real Studio worker instead of the legacy preview modal.
  // Keep the native stores UI and its commerce session/API on the qabs-stores service.
  // The iframe uses the same origin; route its requests by path and Referer so
  // the Studio account API remains on its existing upstream.
  // Isolate commerce API/assets under /commerce so their session and API
  // routing never collide with the Studio account API on the same hostname.
  if (url.pathname.startsWith("/commerce/api/")) {
    const target = new URL(request.url);
    target.pathname = url.pathname.replace(/^\/commerce/, "");
    // Preserve the browser's real Origin so the isolated commerce API can enforce
    // same-origin CSRF checks against https://preview.qabs1.store.
    return env.COMMERCE.fetch(new Request(target.toString(), request));
  }
  if (url.pathname === "/commerce/app.js" || url.pathname === "/commerce/app.css" || url.pathname.startsWith("/commerce/assets/")) {
    const target = new URL(request.url);
    target.pathname = url.pathname.replace(/^\/commerce/, "");
    const upstream = await env.STORES.fetch(new Request(target.toString(), request));
    const type = upstream.headers.get("content-type") || "";
    if (type.includes("javascript") || type.includes("text/css")) {
      let body = await upstream.text();
      if (type.includes("javascript")) body = body.replace(/(['"\x60])\/api\//g, "$1/commerce/api/");
      else body = body.replace(/url\((['"]?)\/assets\//g, "url($1/commerce/assets/");
      const headers = new Headers(upstream.headers);
      headers.delete("content-length"); headers.delete("etag"); headers.set("cache-control", "no-store");
      return new Response(body, {status: upstream.status, statusText: upstream.statusText, headers});
    }
    return upstream;
  }
  if (url.pathname === "/stores-v2/app.mjs") {
    const upstream = await env.STORES.fetch(new Request(request));
    let body = await upstream.text();
    body = body.replace("[['basic','Basic'],['growth','Growth'],['partner','Partner']]", "[['synthetic-basic','خطة تجريبية — Synthetic Basic']]");
    const headers = new Headers(upstream.headers);
    headers.delete("content-length"); headers.delete("etag"); headers.set("cache-control", "no-store");
    return new Response(body, {status: upstream.status, statusText: upstream.statusText, headers});
  }
  if (url.pathname === "/stores-v2/store-api.mjs") {
    const upstream = await env.STORES.fetch(new Request(request));
    const body = (await upstream.text()).replace(/(['"\x60])\/api\//g, "$1/commerce/api/").replace("['basic','growth','partner'].includes(input.plan_id)", "['synthetic-basic'].includes(input.plan_id)");
    const headers = new Headers(upstream.headers);
    headers.delete("content-length"); headers.delete("etag"); headers.set("cache-control", "no-store");
    return new Response(body, {status: upstream.status, statusText: upstream.statusText, headers});
  }
  if (url.pathname === "/stores-v2/full") return Response.redirect(new URL("/stores-v2/my-stores", request.url), 302);
  const workspaceAuthEntry = url.searchParams.get("portal") === "workspace" &&
    ["/login", "/signup", "/forgot-password"].includes(url.pathname);
  if (!workspaceAuthEntry &&
      ((url.pathname === "/login" && url.searchParams.get("portal") === "commerce") ||
       ["/signup", "/forgot-password", "/account"].includes(url.pathname))) {
    const upstream = await env.STORES.fetch(new Request(request));
    const type = upstream.headers.get("content-type") || "";
    if (type.includes("text/html")) {
      let body = await upstream.text();
      body = body.replaceAll('"/app.js', '"/commerce/app.js').replaceAll("'/app.js", "'/commerce/app.js")
                 .replaceAll('"/app.css', '"/commerce/app.css').replaceAll("'/app.css", "'/commerce/app.css")
                 .replaceAll('"/assets/', '"/commerce/assets/').replaceAll("'/assets/", "'/commerce/assets/")
                 .replaceAll('href="/login"', 'href="/login?portal=commerce"')
                 .replaceAll("href='/login'", "href='/login?portal=commerce'");
      const headers = new Headers(upstream.headers);
      headers.delete("content-length"); headers.delete("etag"); headers.set("cache-control", "no-store");
      return new Response(body, {status: upstream.status, statusText: upstream.statusText, headers});
    }
    return upstream;
  }
  // Route the preview's Studio and workspace requests through the native
  // qabs-stores gateway. It owns the session bridge, D1/R2 bindings, and
  // the native /stores-v2 UI. Keep the legacy public site and public API
  // on their existing upstreams.
  if (/^\/(?:studio|workspace)\/api\//.test(url.pathname)) {
    const apiPath = url.pathname.replace(/^\/workspace(?=\/|$)/, "/studio");
    // Keep preview account/API writes on the isolated recovered-dashboard D1.
    // Never proxy preview workspace API traffic through the portal's production API.
    return previewWorkspaceResponse(await previewStudioFetch(request, env, apiPath, false));
  }
  if (request.method === "GET" && (url.pathname === "/workspace/app.js" || url.pathname === "/studio/app.js")) {
    const target = new URL(request.url);
    target.pathname = target.pathname.replace(/^\/studio(?=\/|$)/, "/workspace");
    const upstream = await previewStudioFetch(request, env, target.pathname);
    const headers = new Headers(upstream.headers);
    const type = headers.get("content-type") || "";
    if (!upstream.ok || !type.includes("javascript")) return upstream;
    const code = (await upstream.text()).replaceAll("/studio", "/workspace");
    headers.delete("content-length");
    headers.delete("etag");
    headers.set("cache-control", "no-store");
    headers.set("x-qabs-preview-navigation", "stores-click-guard-v2");
    return new Response(code + STORES_NAV_PATCH, {status: upstream.status, statusText: upstream.statusText, headers});
  }
  if (url.pathname === "/workspace/formation" || url.pathname.startsWith("/workspace/formation/") ||
      url.pathname === "/studio/formation" || url.pathname.startsWith("/studio/formation/")) {
    const target = new URL(request.url);
    target.pathname = target.pathname.replace(/^\/studio(?=\/|$)/, "/workspace");
    return env.STORES.fetch(new Request(target.toString(), request));
  }
  if (url.pathname === "/studio" || url.pathname.startsWith("/studio/") ||
      url.pathname === "/workspace" || url.pathname.startsWith("/workspace/")) {
    const target = new URL(request.url);
    target.pathname = target.pathname.replace(/^\/studio(?=\/|$)/, "/workspace");
    return previewWorkspaceResponse(await previewStudioFetch(request, env, target.pathname));
  }
  if (url.pathname === "/stores-v2" || url.pathname.startsWith("/stores-v2/")) {
    return env.STORES.fetch(new Request(request));
  }
  if (request.method === "GET" || request.method === "HEAD") {
    const workspaceLogin = url.pathname === "/login" && url.searchParams.get("portal") === "workspace";
    if (workspaceLogin || workspaceAuthEntry) {
      const target = new URL(request.url);
      // Workspace auth is a single native screen with login, registration and
      // password-recovery modes. Never send these links into commerce auth.
      target.pathname = "/workspace";
      target.search = "";
      return previewWorkspaceResponse(await previewStudioFetch(request, env, target.pathname));
    }
    const studioPath = url.pathname === "/login" ? "/workspace/login" : url.pathname === "/dashboard" ? "/workspace/dashboard" : url.pathname === "/signup" ? "/workspace/signup" : url.pathname;
    if (url.pathname === "/login" || url.pathname === "/signup" || url.pathname === "/dashboard") {
      const target = new URL(request.url);
      target.pathname = studioPath;
      return previewStudioFetch(request, env, target.pathname);
    }
  }
  if (url.pathname === "/partnerships" || url.pathname.startsWith("/partnerships/")) {
   const target = new URL(url.pathname === "/partnerships" ? "/" : url.pathname, PARTNERSHIPS_ORIGIN);
   target.search = url.search;
   return Response.redirect(target.toString(), 302);
  }
  if (url.pathname.startsWith("/api/") || url.pathname === "/health" || url.pathname === "/diagnostic") return portalApi(request, env);
  if (request.method !== "GET" && request.method !== "HEAD") return new Response("Method not allowed", { status: 405, headers: { allow: "GET, HEAD", "x-content-type-options": "nosniff" } });
  const target = new URL(url.pathname + url.search, FRONTEND_ORIGIN);
  const upstream = await fetch(new Request(target.toString(), request));
  const headers = new Headers(upstream.headers);
  if (request.method === "GET" && (headers.get("content-type") || "").includes("javascript")) {
   const source = await upstream.text();
   const patched = source.includes(LOGIN_GATE_OLD) ? source.replace(LOGIN_GATE_OLD, LOGIN_GATE_NEW) : source;
   headers.delete("content-length");
   headers.delete("etag");
   headers.set("cache-control", "no-store");
   headers.set("x-qabs-preview-source", "qabs-workspace-reference-preview");
   headers.set("x-content-type-options", "nosniff");
   headers.set("x-qabs-login-gate", patched === source ? "unchanged" : "login-enabled");
   return new Response(patched, { status: upstream.status, statusText: upstream.statusText, headers });
  }
  headers.set("x-qabs-preview-source", "qabs-workspace-reference-preview");
  headers.set("x-content-type-options", "nosniff");
  headers.set("referrer-policy", "strict-origin-when-cross-origin");
  headers.set("cache-control", "no-store");
  let response = new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText, headers });
  if (request.method === "GET" && (headers.get("content-type") || "").includes("text/html")) response = new HTMLRewriter()
   .on("head", { element(element) { element.append(LOGIN_BRIDGE, { html: true }); } })
   .on("script", { element(element) {
    const src = element.getAttribute("src");
    if (src && /\/assets\/.*\.js(?:\?.*)?$/.test(src)) element.setAttribute("src", src + (src.includes("?") ? "&" : "?") + "qabs-auth=52");
   } })
   .transform(response);
  return response;
 }
};
