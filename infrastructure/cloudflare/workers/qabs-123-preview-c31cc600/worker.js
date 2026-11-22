const FRONTEND_ORIGIN = "https://a4825d11.qabs-workspace-reference-preview.pages.dev";
const PARTNERSHIPS_ORIGIN = "https://qabs-partnerships-preview-20261113.qabs1store.workers.dev";
// One canonical identity for the QABS manager account across customer/admin views.
const UNIFIED_ADMIN_EMAIL = "n@qabs1.store";
const UNIFIED_AUTH_EMAIL_PATHS = new Set([
 "/api/auth/login",
 "/api/auth/register",
 "/api/auth/forgot-password",
 "/api/auth/password/forgot"
]);

function normalizedEmail(value) {
 return String(value || "").trim().toLowerCase();
}
function isUnifiedAdminEmail(value) {
 return normalizedEmail(value) === UNIFIED_ADMIN_EMAIL;
}
function unifiedEmailRequiredResponse() {
 return Response.json({ error: "unified_admin_email_required" }, {
  status: 403,
  headers: { "cache-control": "no-store", "x-content-type-options": "nosniff" }
 });
}
async function enforceUnifiedAuthEmail(request, path) {
 if (!UNIFIED_AUTH_EMAIL_PATHS.has(path) || request.method === "GET" || request.method === "HEAD") return null;
 const payload = await request.clone().json().catch(() => ({}));
 if (!isUnifiedAdminEmail(payload.email)) return unifiedEmailRequiredResponse();
 return null;
}
async function enforceUnifiedSessionResponse(upstream) {
 if (!upstream.ok) return upstream;
 const data = await upstream.clone().json().catch(() => null);
 const email = data?.email || data?.user?.email;
 if (email && !isUnifiedAdminEmail(email)) return Response.json({ error: "unified_admin_email_required" }, {
  status: 401,
  headers: { "cache-control": "no-store", "x-content-type-options": "nosniff" }
 });
 return upstream;
}
const RESET_ROUTE_BRIDGE = `<script id="qabs-reset-route-bridge">
(function(){
 var match=location.hash.match(/^#\\/reset-password\\/([a-f0-9]{64})$/);
 if(!match)return;
 var token=match[1]; window.__QABS_RESET_TOKEN__=token;
 function show(){
  var auth=document.getElementById('auth'), form=document.getElementById('recoveryForm'), submit=document.getElementById('recoverySubmit');
  var email=document.getElementById('recoveryEmail'), password=document.getElementById('recoveryPassword'), field=document.getElementById('recoveryPasswordField');
  if(!auth||!form||!submit||!password)return false;
  document.querySelectorAll('.view').forEach(function(v){v.classList.toggle('hidden',v.id!=='auth')});
  auth.classList.remove('hidden'); form.classList.remove('hidden');
  var emailField=email&&email.parentElement; if(emailField)emailField.classList.add('hidden');
  if(field)field.classList.remove('hidden'); password.required=true; password.value='';
  var title=document.querySelector('[data-t="authTitle"]'); if(title)title.textContent=document.documentElement.lang==='en'?'Reset password':'استعادة كلمة المرور';
  var note=document.querySelector('[data-t="authNote"]'); if(note)note.textContent=document.documentElement.lang==='en'?'Set a new password for the manager account.':'عيّن كلمة مرور جديدة لحساب المدير.';
  submit.classList.remove('hidden'); submit.disabled=false;
  form.onsubmit=async function(event){
   event.preventDefault(); submit.disabled=true;
   try{
    var response=await fetch('/api/auth/password/reset',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:token,password:password.value})});
    var data=await response.json().catch(function(){return {}});
    if(!response.ok)throw Error(data.error||'reset_failed');
    var feedback=document.getElementById('recoveryFeedback'); if(feedback)feedback.textContent=document.documentElement.lang==='en'?'Password changed. Return to sign in.':'تم تغيير كلمة المرور. ارجع لتسجيل الدخول.';
    submit.classList.add('hidden'); password.value='';
   }catch(error){var feedback=document.getElementById('recoveryFeedback');if(feedback)feedback.textContent=document.documentElement.lang==='en'?'The link is invalid or expired. Request a new link.':'الرابط غير صالح أو منتهي. اطلب رابطًا جديدًا.';submit.disabled=false}
  };
  return true;
 }
 var tries=0, timer=setInterval(function(){if(show()||++tries>100)clearInterval(timer)},100);
 if(document.readyState!=='loading')show(); else document.addEventListener('DOMContentLoaded',show);
})();
</script>`;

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

// Keep the public bundle's known accessibility defects corrected at the edge
// until the independently hosted reference frontend is rebuilt from source.
const PUBLIC_A11Y_REPLACEMENTS = [
 ["#92743A", "#765A00"],
 ["text-[11px] leading-6 text-slate-500", "text-[11px] leading-6 text-slate-600"],
 ["font-mono text-[11px] text-slate-400 tabular-nums shrink-0", "font-mono text-[11px] text-slate-600 tabular-nums shrink-0"],
 ["bg-[#00A896] text-white font-black text-sm flex items-center justify-center font-mono", "bg-[#00A896] text-[#14243E] font-black text-sm flex items-center justify-center font-mono"],
 ["(`h3`,{className:`text-lg font-black text-[#14243E] dark:text-white`,children:u?l.showcasePackageTitleAr:l.showcasePackageTitleEn})", "(`h2`,{className:`text-lg font-black text-[#14243E] dark:text-white`,children:u?l.showcasePackageTitleAr:l.showcasePackageTitleEn})"]
];

function patchPublicBundle(source) {
 let patched = source;
 for (const [from, to] of PUBLIC_A11Y_REPLACEMENTS) {
  patched = patched.split(from).join(to);
 }
 return patched;
}
const RESET_RECOVERY_PATCHES = [
 [
  "function readRecoveryHash(){const m=location.hash.match(/^#\\/reset-password\\/([a-f0-9]{64})$/);if(m){const token=m[1];history.replaceState(null,'',location.pathname+location.search);openRecovery(token)}}",
  "function readRecoveryHash(){const m=location.hash.match(/^#\\/reset-password\\/([a-f0-9]{64})$/);if(m){const token=m[1];window.__QABS_RESET_RECOVERY__=true;history.replaceState(null,'',location.pathname+location.search);openRecovery(token)}}"
 ],
 [
  "if(currentUser)await routeFromHash();else baseShow('auth')",
  "if(currentUser){if(!window.__QABS_RESET_RECOVERY__)await routeFromHash();else baseShow('auth')}else baseShow('auth')"
 ]
];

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
  target.pathname = "/workspace/api/me";
  const upstream = await env.DIRECT_API.fetch(new Request(target.toString(), request));
  if (!upstream.ok) {
   if (upstream.status === 401) return Response.json({ authenticated: false, user: null, csrfToken: null }, { status: 200, headers: { "cache-control": "no-store", "x-content-type-options": "nosniff" } });
   return upstream;
  }
  const data = await upstream.json();
  if (data.email && !isUnifiedAdminEmail(data.email)) return Response.json({ authenticated: false, user: null, csrfToken: null, error: "unified_admin_email_required" }, { status: 401, headers: { "cache-control": "no-store", "x-content-type-options": "nosniff" } });
  const headers = new Headers(upstream.headers);
  headers.delete("content-length");
  headers.set("content-type", "application/json; charset=utf-8");
  return new Response(JSON.stringify({ authenticated: true, user: { id: data.id, email: data.email, role: data.role, emailVerified: data.emailVerified }, csrfToken: data.csrfToken || data.csrf || null }), { status: upstream.status, headers });
 }
 if (url.pathname === "/api/me") {
  const target = new URL(request.url);
  target.pathname = "/workspace/api/me";
  const upstream = await env.DIRECT_API.fetch(new Request(target.toString(), request));
  return enforceUnifiedSessionResponse(upstream);
 }
 if (url.pathname === "/api/workspace/bootstrap") {
  const target = new URL(request.url);
  target.pathname = "/workspace/api/me";
  const upstream = await env.DIRECT_API.fetch(new Request(target.toString(), request));
  if (!upstream.ok) return upstream;
  const data = await upstream.json();
  const empty = { documents: [], products: [], orders: [], stores: [], companies: [], serviceRequests: [], categories: [], teamMembers: [], customers: [], discounts: [], shippingZones: [], storePages: [], backups: [], subscription: null, subscriptionHistory: [], invoices: [], creditLedger: [], notifications: [], tickets: [], auditLogs: [] };
  return Response.json({ ...empty, user: { id: data.id, name: data.email, email: data.email, role: data.role, emailVerified: data.emailVerified } }, { headers: { "cache-control": "no-store", "x-content-type-options": "nosniff" } });
 }
 const aliases = { "/api/auth/forgot-password": "/api/auth/password/forgot", "/api/auth/reset-password": "/api/auth/password/reset" };
 const targetPath = aliases[url.pathname] || (url.pathname.startsWith("/api/auth/") ? url.pathname : null);
 if (targetPath) {
  const canonicalPath = targetPath;
  const guard = await enforceUnifiedAuthEmail(request, canonicalPath);
  if (guard) return guard;
  const target = new URL(request.url);
  target.pathname = "/workspace" + targetPath;
  const headers = new Headers(request.headers);
  let body;
  if (request.method !== "GET" && request.method !== "HEAD") {
   const payload = await request.clone().json().catch(() => ({}));
   body = JSON.stringify(url.pathname === "/api/auth/reset-password" ? { token: payload.token, password: payload.newPassword } : payload);
   headers.set("content-type", "application/json");
  }
  return env.DIRECT_API.fetch(new Request(target.toString(), { method: request.method, headers, body }));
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
   .on("input", { element(element) {
    if (element.getAttribute("id") === "navSearch") element.setAttribute("role", "combobox");
   }})
   .on("body", { element(element) {
    element.append(RESET_ROUTE_BRIDGE, { html: true });
   }})
   .on("script", { element(element) {
    const src = element.getAttribute("src");
    const srcPath = (src || "").split("?", 1)[0];
    if (srcPath === "/workspace/app.js" || srcPath === "/studio/app.js") {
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
  // Studio is the canonical authentication entry point. Keep the existing
  // public preview available elsewhere, but route auth and Studio assets to
  // the real Studio worker instead of the legacy preview modal.
  if (request.method === "GET" || request.method === "HEAD") {
   if (url.pathname === "/studio/app.js" || url.pathname === "/workspace/app.js") {
    const asset = new URL("https://qabs-stores.qabs1store.workers.dev/workspace/app.js");
    asset.search = url.search;
    const upstream = await fetch(asset.toString(), { headers: { "accept": "application/javascript,text/javascript,*/*" } });
    const headers = new Headers(upstream.headers);
    headers.delete("content-length");
    headers.delete("etag");
    headers.set("cache-control", "no-store");
    headers.set("content-type", "application/javascript; charset=utf-8");
    let source = await upstream.text();
    if (upstream.ok) {
     source = source.replace(
      'checks_en:["Define matching fields","Define discrepancy handling","Approve invoice format"],{root:"banking"',
      'checks_en:["Define matching fields","Define discrepancy handling","Approve invoice format"]},{root:"banking"'
     ).replace(
      'checks_en:["Document official issuer terms","Match residence, entity and activity","Review compliance and fees","Confirm sandbox or secure referral flow","Never request card details or passwords inside Qabs"]}},{root:"integrations"',
      'checks_en:["Document official issuer terms","Match residence, entity and activity","Review compliance and fees","Confirm sandbox or secure referral flow","Never request card details or passwords inside Qabs"]},{root:"integrations"'
     );
    }
    return new Response(source, { status: upstream.status, statusText: upstream.statusText, headers });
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
    const upstream = await env.DIRECT_API.fetch(new Request(target.toString(), {
     method: "GET",
     headers
    }));
    return rewriteStudioDocument(upstream, "canonical-special");
   }
   if (url.pathname === "/signup") {
    return Response.redirect(new URL("/login?portal=workspace#/signup", request.url).toString(), 302);
   }
   if (url.pathname === "/admin") {
    return Response.redirect(new URL("/login?portal=workspace#/admin", request.url).toString(), 302);
   }
   const workspaceLogin = url.pathname === "/login" && url.searchParams.get("portal") === "workspace";
   if (workspaceLogin) {
    // Every login entry point uses the same Studio HTML, API, cookie, and role model.
    const target = new URL(request.url);
    target.pathname = "/workspace";
    target.search = "";
    target.searchParams.set("studio", "1");
    const headers = new Headers(request.headers);
    headers.delete("host");
    headers.delete("content-length");
    const upstream = await env.DIRECT_API.fetch(new Request(target.toString(), { method: "GET", headers }));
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
  // The Studio bundle is served with /workspace as its API base path.
  // Forward those API calls for every method; the previous read-only gate
  // returned 405 for login, registration, and all authenticated mutations.
  if (url.pathname === "/workspace/api" || url.pathname.startsWith("/workspace/api/")) {
   const canonicalPath = url.pathname.slice("/workspace".length);
   const guard = await enforceUnifiedAuthEmail(request, canonicalPath);
   if (guard) return guard;
   const upstream = await env.DIRECT_API.fetch(new Request(request));
   return canonicalPath === "/api/me" ? enforceUnifiedSessionResponse(upstream) : upstream;
  }
  if (url.pathname === "/studio/api" || url.pathname.startsWith("/studio/api/")) {
   const canonicalPath = url.pathname.slice("/studio".length);
   const guard = await enforceUnifiedAuthEmail(request, canonicalPath);
   if (guard) return guard;
   const target = new URL(request.url);
   target.pathname = "/workspace" + canonicalPath;
   const upstream = await env.DIRECT_API.fetch(new Request(target.toString(), request));
   return canonicalPath === "/api/me" ? enforceUnifiedSessionResponse(upstream) : upstream;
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
   const loginPatched = source.includes(LOGIN_GATE_OLD) ? source.replace(LOGIN_GATE_OLD, LOGIN_GATE_NEW) : source;
   const patched = patchPublicBundle(loginPatched);
   headers.delete("content-length");
   headers.delete("etag");
   headers.set("cache-control", "no-store");
   headers.set("x-qabs-preview-source", "qabs-workspace-reference-preview");
   headers.set("x-content-type-options", "nosniff");
   headers.set("x-qabs-login-gate", loginPatched === source ? "unchanged" : "login-enabled");
   headers.set("x-qabs-a11y", patched === loginPatched ? "unchanged" : "contrast-heading-fixed");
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
