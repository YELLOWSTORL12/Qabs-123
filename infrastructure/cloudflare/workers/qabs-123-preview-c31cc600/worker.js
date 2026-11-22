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
const DASHBOARD_REORDER = `
;(()=>{
 const order=["home","formation","stores","projects","templates","builder","cloud","integrations","domains","credits","notifications","settings","admin"];
 const rank=new Map(order.map((key,index)=>[key,index]));
 let applying=false;
 const apply=()=>{
  const nav=document.querySelector("#mainSidebar .nav");
  if(!nav)return false;
  const groups=[];let group=null;
  for(const node of Array.from(nav.children)){
   if(node.matches&&node.matches("button[data-view]")){group={key:node.dataset.view,nodes:[]};groups.push(group)}
   if(!group){groups.push({key:"home",nodes:[node]})}else group.nodes.push(node);
  }
  groups.sort((a,b)=>(rank.get(a.key)??999)-(rank.get(b.key)??999));
  const desired=groups.flatMap(item=>item.nodes);
  const current=Array.from(nav.children);
  const home=document.querySelector("#home");
  const homeDesired=home?[...[".welcome",".stats",".columns",".hero"].map(selector=>home.querySelector(":scope > "+selector)).filter(Boolean)]:[];
  const homeCurrent=home?Array.from(home.children):[];
  if(applying)return true;
  applying=true;
  if(desired.some((node,index)=>current[index]!==node))for(const node of desired)nav.append(node);
  if(home&&homeDesired.some((node,index)=>homeCurrent[index]!==node))for(const node of homeDesired)home.append(node);
  applying=false;
  nav.dataset.qabsReordered="studio-priority-v2";
  if(home)home.dataset.qabsHomeReordered="summary-first-v1";
  return true;
 };
 const observer=new MutationObserver(()=>apply());
 observer.observe(document.documentElement,{childList:true,subtree:true});
 apply();
 window.addEventListener("hashchange",apply);
})();
`;

async function portalApi(request, env) {
 const url = new URL(request.url);
 if (url.pathname === "/api/health") return Response.json({ status: "ok", environment: "production-limited", worker: "qabs-digital-portal-staging", api: "configured", payments: false }, { headers: { "cache-control": "no-store", "x-content-type-options": "nosniff" } });
 if (url.pathname === "/api/auth/session") {
  const target = new URL(request.url);
  target.pathname = "/api/me";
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
  target.pathname = "/api/me";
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
  target.pathname = targetPath;
  const headers = new Headers(request.headers);
  let body;
  if (request.method !== "GET" && request.method !== "HEAD") {
   const payload = await request.clone().json().catch(() => ({}));
   body = JSON.stringify(url.pathname === "/api/auth/reset-password" ? { token: payload.token, password: payload.newPassword } : payload);
   headers.set("content-type", "application/json");
  }
  return env.API.fetch(new Request(target.toString(), { method: request.method, headers, body }));
 }
 return env.API.fetch(request);
}

function rewriteStudioDocument(upstream, routeHeader) {
 const headers = new Headers(upstream.headers);
 headers.delete("content-length");
 headers.set("cache-control", "no-store");
 if (routeHeader) headers.set("x-qabs-studio-route", routeHeader);
 let response = new Response(upstream.body, {
  status: upstream.status,
  statusText: upstream.statusText,
  headers
 });
 if ((headers.get("content-type") || "").includes("text/html")) {
  response = new HTMLRewriter()
   .on("script", { element(element) {
    const src = element.getAttribute("src");
    if (src === "/workspace/app.js" || src === "/studio/app.js") {
     element.setAttribute("src", "/workspace/app.js?qabs-dashboard=studio-priority-v3");
    }
   }})
   .transform(response);
 }
 return response;
}

export default {
 async fetch(request, env) {
  const url = new URL(request.url);
  // Studio is served through the stores workspace gateway. That gateway
  // delegates auth and Studio APIs to the existing Studio Worker while
  // attaching the same-session commerce workspace routes.
  if (request.method === "GET" || request.method === "HEAD") {
   const commercePortalAuth = ["/login", "/signup", "/forgot-password"].includes(url.pathname) && url.searchParams.get("portal") === "commerce";
   if (commercePortalAuth) {
    if (!env.STORES?.fetch) return Response.json({ error: "commerce_identity_unavailable" }, { status: 503, headers: { "cache-control": "no-store" } });
    return env.STORES.fetch(new Request(request));
   }
   if (url.pathname === "/admin" || url.pathname === "/admin/") {
    return Response.redirect(url.origin + "/studio#/admin", 302);
   }
   if (url.pathname === "/forgot-password") {
    return Response.redirect(url.origin + "/studio", 302);
   }
   if (url.pathname === "/studio/app.js" || url.pathname === "/workspace/app.js") {
    const upstream = await env.STORES.fetch(new Request(request));
    const headers = new Headers(upstream.headers);
    const type = headers.get("content-type") || "";
    if (!upstream.ok || !type.includes("javascript")) return upstream;
    const source = await upstream.text();
    headers.delete("content-length");
    headers.delete("etag");
    headers.set("cache-control", "no-store");
    headers.set("x-qabs-dashboard-order", "studio-priority-v2");
    return new Response(source + "\n" + DASHBOARD_REORDER, {status: upstream.status, statusText: upstream.statusText, headers});
   }
   if (url.pathname === "/studio") {
    const target = new URL(request.url);
    target.pathname = "/workspace";
    target.searchParams.set("studio", "1");
    // The Studio service normalizes /studio to /workspace with a 302 when
    // addressed through the service binding. Fetch the already-routed public
    // /workspace entry instead, then return its HTML at the canonical URL.
    // This preserves /studio#/home without exposing the legacy path.
    const headers = new Headers(request.headers);
    headers.delete("host");
    headers.delete("content-length");
    const upstream = await env.STORES.fetch(new Request(target.toString(), {
     method: "GET",
     headers
    }));
    return rewriteStudioDocument(upstream, "canonical-special");
   }
   const workspaceLogin = url.pathname === "/login" && url.searchParams.get("portal") === "workspace";
   if (workspaceLogin) {
    // Workspace login must use the canonical Studio auth surface; do not
    // reopen the legacy portal login when a workspace hash is requested.
    const target = new URL(request.url);
    target.pathname = "/studio";
    target.search = "";
    const upstream = await env.STORES.fetch(new Request(target.toString(), request));
    return rewriteStudioDocument(upstream, "workspace-login");
   }
   const studioPath = url.pathname === "/login" ? "/workspace/login" : url.pathname === "/dashboard" ? "/workspace/dashboard" : url.pathname;
   if (url.pathname === "/login" || url.pathname === "/signup" || url.pathname === "/dashboard" || url.pathname === "/studio" || url.pathname === "/workspace" || url.pathname.startsWith("/studio/") || url.pathname.startsWith("/workspace/")) {
    const target = new URL(request.url);
    target.pathname = studioPath;
    const upstream = await env.DIRECT_API.fetch(new Request(target.toString(), request));
    return rewriteStudioDocument(upstream, "studio-alias");
   }
  }
  const commerceReferer = request.headers.get("referer");
  if (commerceReferer && env.STORES?.fetch) {
   try {
    const source = new URL(commerceReferer);
    if (source.origin === url.origin && (source.pathname.startsWith("/stores-v2/") || (["/login", "/signup", "/forgot-password"].includes(source.pathname) && source.searchParams.get("portal") === "commerce"))) {
     return env.STORES.fetch(request);
    }
   } catch {}
  }
  const commerceIdentityRoutes = new Set(["/api/identity-link", "/api/identity-link/link", "/api/identity-link/unlink", "/api/auth/workspace-session"]);
  if (url.pathname === "/stores-v2" || url.pathname.startsWith("/stores-v2/")) {
   if (!env.STORES?.fetch) return new Response("Store workspace unavailable", { status: 503, headers: { "cache-control": "no-store" } });
   return env.STORES.fetch(request);
  }
  if (commerceIdentityRoutes.has(url.pathname)) {
   if (!env.STORES?.fetch) return Response.json({ error: "commerce_identity_unavailable" }, { status: 503, headers: { "cache-control": "no-store" } });
   return env.STORES.fetch(request);
  }
  // The Studio bundle is served with /workspace as its API base path.
  // Forward those API calls for every method; the previous read-only gate
  // returned 405 for login, registration, and all authenticated mutations.
  if (url.pathname === "/workspace/api" || url.pathname.startsWith("/workspace/api/")) {
   return env.STORES.fetch(new Request(request));
  }
  if (url.pathname === "/studio/api" || url.pathname.startsWith("/studio/api/")) {
   const target = new URL(request.url);
   target.pathname = "/workspace" + url.pathname.slice("/studio".length);
   return env.STORES.fetch(new Request(target.toString(), request));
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
