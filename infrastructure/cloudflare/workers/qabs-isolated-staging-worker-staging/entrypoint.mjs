import {
  currentUser,
  logIn,
  logOut,
  signUp,
  sessionCookie,
  parseCookies,
  consumeAuthRateLimit,
  requestSessionToken,
  sha256
} from './auth.mjs';
import { platformRoute } from './platform.mjs';
import { commerceRoute } from './commerce.mjs';
import { nativeStoreCommerceRoute } from './native-store-commerce.mjs';
import { formationServicesRoute } from './formation-services.mjs';
import { renderWorkspace } from './workspace-ui.mjs';
import { formationRoute } from './formation.mjs';
import {
  EXPECTED_D1_NAME,
  EXPECTED_D1_UUID,
  EXPECTED_R2_BUCKET,
  EXPECTED_WORKER_NAME,
  assertIsolatedRuntime
} from './manifest-guard.mjs';

export function diagnosticPayload() {
  return {
    status: 'ok', environment: 'staging', worker: `${EXPECTED_WORKER_NAME}-staging`,
    bindings: { DB: 'configured', ARTIFACTS: 'configured' },
    data: 'not-read', secrets: 'not-read', routes: 'none', serviceBindings: 'none'
  };
}

function json(payload, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extraHeaders } });
}

function html(body, status = 200, extraHeaders = {}) {
  return new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'", 'x-content-type-options': 'nosniff', ...extraHeaders } });
}

function redirect(location, headers = {}) {
  return new Response(null, { status: 302, headers: { location, 'cache-control': 'no-store', ...headers } });
}

function escapeHtml(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('\"', '&quot;').replaceAll("'", '&#39;');
}

function isSameOrigin(request) {
  const origin = request.headers.get('origin');
  return Boolean(origin) && origin === new URL(request.url).origin;
}

const CSRF_COOKIE = '__Host-qabs_csrf';
const CSRF_HEADER = 'x-csrf-token';
function csrfToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let binary = ''; for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}
function csrfCookie(token, maxAge = 3600) {
  return CSRF_COOKIE + '=' + encodeURIComponent(token) + '; Max-Age=' + maxAge + '; Path=/; HttpOnly; Secure; SameSite=Strict';
}
async function tokenForSession(request) {
  const token = requestSessionToken(request);
  return token ? sha256('qabs-csrf-v1:' + token) : null;
}
async function validCsrf(request) {
  const rawCookies = request.headers.get('cookie') || '';
  if (rawCookies.split(';').filter(part => part.trim().startsWith(CSRF_COOKIE + '=')).length !== 1) return false;
  const cookie = parseCookies(rawCookies)[CSRF_COOKIE];
  const header = request.headers.get(CSRF_HEADER);
  if (!cookie || !header || !/^[A-Za-z0-9_-]{40,128}$/.test(header) || cookie.length !== header.length || cookie !== header) return false;
  const expected = await tokenForSession(request);
  return !expected || expected === header;
}

async function readJson(request) {
  try {
    const body = await request.json();
    return body && typeof body === 'object' ? body : {};
  } catch { return {}; }
}

function pageShell(title, body, script = '') {
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>
:root{color-scheme:light;--navy:#081b36;--navy2:#102a4b;--gold:#c99b3b;--ink:#142033;--muted:#637083;--line:#e7ebf0;--paper:#f6f8fb}*{box-sizing:border-box}body{margin:0;font-family:Arial,"Noto Sans Arabic",sans-serif;color:var(--ink);background:var(--paper)}a{color:inherit}.top{height:66px;background:var(--navy);color:#fff;display:flex;align-items:center;justify-content:space-between;padding:0 clamp(18px,5vw,72px)}.brand{display:flex;gap:10px;align-items:center;font-weight:700}.mark{width:34px;height:34px;border:2px solid var(--gold);border-radius:11px;display:grid;place-items:center;color:var(--gold)}.top a{text-decoration:none;color:#dfe8f5;font-size:14px}.wrap{max-width:1080px;margin:0 auto;padding:clamp(38px,8vw,88px) 20px}.card{max-width:520px;margin:0 auto;background:#fff;border:1px solid var(--line);border-radius:24px;padding:clamp(24px,5vw,46px);box-shadow:0 20px 60px #0b1e3a12}.eyebrow{color:var(--gold);font-weight:700;font-size:13px;letter-spacing:.04em}.badge{display:inline-block;background:#fff3cf;color:#76540d;border:1px solid #e6c46a;border-radius:999px;padding:6px 11px;font-size:12px;font-weight:700;margin:8px 0}.hero h1{color:var(--navy);font-size:clamp(29px,5vw,46px);line-height:1.2;margin:12px 0}.hero p{color:var(--muted);line-height:1.8}.label{display:block;color:var(--navy);font-size:14px;font-weight:700;margin:22px 0 8px}input{width:100%;border:1px solid #cfd7e2;border-radius:12px;padding:14px;font-size:16px;direction:ltr;text-align:left}input:focus{outline:3px solid #c99b3b44;border-color:var(--gold)}button{width:100%;border:0;border-radius:12px;padding:14px;font-size:16px;font-weight:700;cursor:pointer;background:var(--navy);color:white;margin-top:22px}button.secondary{background:#eef2f7;color:var(--navy)}button:disabled{opacity:.65;cursor:wait}.notice{border-radius:12px;padding:12px 14px;margin:16px 0;line-height:1.6;font-size:14px}.info{background:#fff8e7;color:#725419}.error{background:#fff0f0;color:#9f2727}.ok{background:#edf9f1;color:#17653a}.meta{color:var(--muted);font-size:13px;line-height:1.7}.links{display:flex;justify-content:space-between;gap:12px;margin-top:20px;font-size:13px;color:var(--muted)}.links a{text-decoration:none}.workspace{max-width:900px;margin:auto}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:16px;margin-top:24px}.tile{background:#fff;border:1px solid var(--line);border-radius:18px;padding:20px}.tile h2{font-size:17px;color:var(--navy);margin-top:0}.tile p{color:var(--muted);line-height:1.7;font-size:14px}.row{display:flex;align-items:center;justify-content:space-between;gap:12px}.row button{width:auto;margin:0;padding:10px 16px;font-size:14px};:root{--canvas:#f5f1e8}body{background:var(--canvas)}.app{max-width:1440px;margin:auto;display:grid;grid-template-columns:240px 1fr;min-height:calc(100vh - 66px)}.sidebar{background:#fff;border-left:1px solid var(--line);padding:24px 16px}.navlink{display:block;padding:13px;margin:6px 0;border-radius:12px;text-decoration:none;color:#526075}.navlink.active{background:var(--navy);color:#fff}.main{padding:clamp(18px,4vw,46px)}.welcome{background:linear-gradient(110deg,#081b36,#17395e);color:#fff;border-radius:22px;padding:30px}.welcome h1{margin:8px 0;font-size:clamp(24px,3vw,34px)}.welcome p{color:#dce5f0;line-height:1.8}.actions{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;margin-top:18px}.action{background:#fff;border:1px solid var(--line);border-radius:16px;padding:20px;text-decoration:none}.action strong{display:block;color:var(--navy);margin:10px 0}.action span{color:var(--muted);font-size:13px}.panel{background:#fff;border:1px solid var(--line);border-radius:16px;padding:20px;margin-top:18px}.storeitem{display:flex;justify-content:space-between;align-items:center;padding:15px;border:1px solid var(--line);border-radius:12px;margin-top:10px}.storeitem h3{margin:0 0 5px;color:var(--navy)}.storeitem p{margin:0;color:var(--muted);font-size:13px}.status{background:#fff3cf;color:#76540d;border-radius:30px;padding:6px 10px;font-size:12px}.primary{background:var(--navy);color:#fff;border:0;border-radius:10px;padding:11px 16px;cursor:pointer}.fieldrow{display:flex;gap:10px;flex-wrap:wrap;margin-top:12px}.fieldrow input{flex:1;min-width:150px}.empty{text-align:center;padding:28px;color:var(--muted)}@media(max-width:800px){.app{grid-template-columns:1fr}.sidebar{display:flex;overflow:auto;padding:8px}.navlink{white-space:nowrap;margin:0;padding:10px}.main{padding:18px 12px}.actions{grid-template-columns:repeat(2,1fr)}}@media(max-width:480px){.actions{grid-template-columns:1fr}.storeitem{align-items:flex-start;flex-direction:column}.top{padding:0 14px}}
</style></head><body>${body}${script}</body></html>`;
}

function loginPage() {
  const body = `<header class="top"><div class="brand"><span class="mark">Q</span><span>قبس الرقمية</span></div><a href="/">الصفحة الرئيسية</a></header><main class="wrap"><section class="card"><div class="hero"><div class="eyebrow">QABS DIGITAL PORTAL</div><h1>مرحبًا بعودتك</h1><p>سجّل الدخول إلى مساحة أعمالك لمتابعة الخدمات والطلبات بطريقة أوضح.</p></div><div id="notice" class="notice info">بيئة Staging للاختبار فقط — لا تستخدم بيانات حساسة.</div><form id="login"><label class="label" for="email">البريد الإلكتروني</label><input id="email" name="email" type="email" autocomplete="username" required><label class="label" for="password">كلمة المرور</label><input id="password" name="password" type="password" autocomplete="current-password" minlength="12" required><button id="submit" type="submit">تسجيل الدخول</button></form><button id="signup" class="secondary" type="button">إنشاء حساب تجريبي</button><div class="links"><a href="/">العودة للرئيسية</a><span>جلسة آمنة مؤقتة</span></div><p class="meta">لا يتم تفعيل الدفع أو تنفيذ الطلبات من خلال هذه النسخة. الحسابات هنا مخصصة لاختبار المصادقة وعزل الصلاحيات.</p></section></main>`;
  const script = `<script>(()=>{const form=document.querySelector('#login'),emailInput=document.querySelector('#email'),passwordInput=document.querySelector('#password'),notice=document.querySelector('#notice'),submit=document.querySelector('#submit'),signup=document.querySelector('#signup');const message=(text,kind='info')=>{notice.textContent=text;notice.className='notice '+kind};async function post(path,payload){const c=await window['fetch']('/api/auth/csrf',{credentials:'same-origin'});const t=await c.json();if(!c.ok||!t.csrfToken)throw new Error('CSRF_UNAVAILABLE');const r=await window['fetch'](path,{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json','x-csrf-token':t.csrfToken},body:JSON.stringify(payload)});let b={};try{b=await r.json()}catch{}if(!r.ok)throw new Error(b.error||'تعذر إتمام العملية');return b}form.addEventListener('submit',async e=>{e.preventDefault();submit.disabled=true;message('جارٍ التحقق من بيانات الدخول...');try{await post('/api/auth/login',{email:emailInput.value,password:passwordInput.value});location.href='/workspace'}catch(err){message('البريد أو كلمة المرور غير صحيحة.', 'error')}finally{submit.disabled=false}});signup.addEventListener('click',async()=>{if(!form.reportValidity()){message('أدخل بريدًا صحيحًا وكلمة مرور من ١٢ حرفًا على الأقل.','error');return}const email=emailInput.value,password=passwordInput.value;signup.disabled=true;try{await post('/api/auth/signup',{email,password});location.href='/workspace'}catch(err){const messages={ACCOUNT_EXISTS:'الحساب موجود؛ استخدم تسجيل الدخول.',INVALID_EMAIL:'أدخل بريدًا إلكترونيًا صحيحًا.',INVALID_PASSWORD:'كلمة المرور يجب أن تكون ١٢ حرفًا على الأقل.'};message(messages[err.message]||'تعذر إنشاء الحساب التجريبي.','error')}finally{signup.disabled=false}})})();</script>`;
  return pageShell('تسجيل الدخول إلى قبس', body, script);
}

function workspacePage(user, storesPage = false) {
  const email = escapeHtml(user.email);
  const nav = '<aside class="sidebar"><a class="navlink '+(storesPage?'':'active')+'" href="/workspace">⌂ الرئيسية</a><a class="navlink '+(storesPage?'active':'')+'" href="/workspace/stores">▦ متاجري</a><a class="navlink" href="/company-formation">◈ تأسيس الشركات</a><a class="navlink" href="/workspace/workflows">✦ خدمات قبس</a></aside>';
  const dashboard = '<section class="welcome"><div class="eyebrow">مساحة أعمالك في قبس</div><h1>أهلًا بك، '+email+'</h1><p>تابع متاجرك وخدماتك وطلباتك في مكان واحد.</p></section><h2 style="color:var(--navy);margin-top:28px">ابدأ من هنا</h2><section class="actions"><a class="action" href="/workspace/stores">▦<strong>متاجري</strong><span>عرض المتاجر وإنشاء متجر جديد</span></a><a class="action" href="/recovered-formation/studio/formation">◈<strong>تأسيس الشركات</strong><span>خدمات التأسيس والامتثال والتجديدات</span></a><a class="action" href="/workspace/workflows">✦<strong>خدمات قبس</strong><span>الهوية والتقنية والتسويق والاستشارات</span></a></section><section class="panel"><strong>مساحة آمنة</strong><p class="meta">الدور: '+escapeHtml(user.role)+' · البيانات مرتبطة بحسابك الحالي.</p></section>';
  const stores = '<h2 style="color:var(--navy)">متاجري</h2><section class="panel"><div id="storeNotice" class="meta" role="status">جارٍ تحميل المتاجر...</div><div id="storeList"></div><button id="showCreate" class="primary" type="button" style="width:auto">+ إنشاء متجر</button><form id="createStore" hidden><div class="fieldrow"><input name="name" maxlength="160" placeholder="اسم المتجر" required><input name="slug" maxlength="80" placeholder="store-name" pattern="[a-zA-Z0-9][a-zA-Z0-9-]{0,78}[a-zA-Z0-9]" required><button class="primary" type="submit">حفظ كمسودة</button></div></form></section>';
  const body = '<header class="top"><div class="brand"><span class="mark">Q</span><span>مساحة عمل قبس</span></div><div class="row"><span style="color:#fff;font-size:13px">'+email+'</span><button id="logout" type="button" style="width:auto;margin:0;background:#fff;color:#081b36">خروج</button></div></header><div class="app">'+nav+'<main class="main">'+(storesPage?stores:dashboard)+'</main></div>';
  const script = '<script>(function(){async function csrf(){var r=await fetch("/api/auth/csrf",{credentials:"same-origin"}),b=await r.json();if(!r.ok||!b.csrfToken)throw Error("CSRF_UNAVAILABLE");return b.csrfToken}document.querySelector("#logout").addEventListener("click",async function(){try{var t=await csrf();await fetch("/api/auth/logout",{method:"POST",credentials:"same-origin",headers:{"x-csrf-token":t}})}finally{location.href="/login?portal=workspace"}});'+(storesPage?'var note=document.querySelector("#storeNotice"),list=document.querySelector("#storeList"),form=document.querySelector("#createStore"),toggle=document.querySelector("#showCreate");function render(items){list.replaceChildren();if(!items.length){var empty=document.createElement("div");empty.className="empty";empty.textContent="لا توجد متاجر في حسابك حتى الآن.";list.append(empty);return}items.forEach(function(x){var row=document.createElement("article"),info=document.createElement("div"),h=document.createElement("h3"),p=document.createElement("p"),st=document.createElement("span");row.className="storeitem";h.textContent=x.name;p.textContent="/"+x.slug;st.className="status";st.textContent=x.status==="draft"?"مسودة":x.status;info.append(h,p);row.append(info,st);list.append(row)})}async function load(){note.textContent="جارٍ تحميل المتاجر...";try{var r=await fetch("/api/platform/stores",{credentials:"same-origin"}),b=await r.json();if(!r.ok)throw Error(b.error||"failed");render(Array.isArray(b.stores)?b.stores:[]);note.textContent=""}catch(e){note.textContent="تعذر تحميل المتاجر. حاول تحديث الصفحة.";note.className="notice error"}}toggle.addEventListener("click",function(){form.hidden=!form.hidden});form.addEventListener("submit",async function(e){e.preventDefault();var btn=form.querySelector("button");btn.disabled=true;try{var token=await csrf(),r=await fetch("/api/platform/stores",{method:"POST",credentials:"same-origin",headers:{"content-type":"application/json","x-csrf-token":token},body:JSON.stringify({name:form.name.value.trim(),slug:form.slug.value.trim().toLowerCase()})}),b=await r.json();if(!r.ok)throw Error(b.error||"failed");form.reset();form.hidden=true;await load();note.textContent="تم حفظ المتجر كمسودة.";note.className="notice ok"}catch(e){note.textContent=e.message==="STORE_SLUG_EXISTS"?"الرابط مستخدم بالفعل.":e.message==="INVALID_STORE"?"تحقق من اسم المتجر والرابط.":"تعذر إنشاء المتجر.";note.className="notice error"}finally{btn.disabled=false}});load();':'')+'})();</script>';
  return pageShell(storesPage?'متاجري — قبس':'لوحة التحكم — قبس',body,script);
}

const worker = {
  async fetch(request, env) {
    try { assertIsolatedRuntime(env); } catch (error) { return json({ status: 'blocked', error: error.message }, 500); }
    const url = new URL(request.url);
    if (url.pathname.startsWith('/studio/api/')) url.pathname = '/api' + url.pathname.slice('/studio/api'.length);
    if (request.method === 'GET' && (url.pathname === '/health' || url.pathname === '/diagnostic')) return json(diagnosticPayload());
    if (request.method === 'GET' && url.pathname === '/api/auth/csrf') {
      const token = await tokenForSession(request) || csrfToken();
      return json({ csrfToken: token }, 200, { 'set-cookie': csrfCookie(token) });
    }
    if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method)) {
      if (!isSameOrigin(request)) return json({ error: 'ORIGIN_NOT_ALLOWED' }, 403);
      if (!await validCsrf(request)) return json({ error: 'CSRF_INVALID' }, 403);
    }
    if (url.pathname.startsWith('/recovered-formation/') && url.pathname !== '/recovered-formation/studio/formation') return env.RECOVERED_FORMATION.fetch(request);
    if (url.pathname.startsWith('/recovered-dashboard/')) return env.RECOVERED_DASHBOARD.fetch(request);
    if (url.pathname.startsWith('/recovered-commerce/')) return env.RECOVERED_COMMERCE.fetch(request);
    if (request.method === 'GET' && url.pathname === '/') return html(pageShell('قبس الرقمية — Staging', `<header class="top"><div class="brand"><span class="mark">Q</span><span>قبس الرقمية</span></div><a href="/login?portal=workspace">تسجيل الدخول</a></header><main class="wrap"><section class="card"><div class="eyebrow">QABS STAGING</div><span class="badge">تجريبي — غير مفعّل للإنتاج</span><h1 style="color:#081b36">بوابة قبس الرقمية</h1><p>نسخة اختبار معزولة للمصادقة والرحلة الأساسية. لا معاملات مالية أو بيانات إنتاج.</p><p class="meta">خدمات التأسيس: تأسيس الشركات الأمريكية · الامتثال والتجديدات. خدمات قبس الأخرى غير المرتبطة بالمتاجر: الدفع وحسابات الأعمال · الهوية البصرية · المواقع والأنظمة المخصصة · التسويق وإدارة التواصل · الاستشارات وتنظيم الأعمال · الحلول الرقمية والأتمتة.</p><a href="/login?portal=workspace"><button type="button">فتح صفحة الدخول</button></a><div class="links"><a href="/health">Health</a><a href="/control-center/">مركز التحكم</a></div></section></main>`));
    if (request.method === 'GET' && url.pathname === '/login') return html(loginPage());
    if (request.method === 'GET' && url.pathname === '/workspace') { const user = await currentUser(env.DB, request); return user ? html(workspacePage(user, false)) : redirect('/login?portal=workspace'); }
    if (request.method === 'GET' && url.pathname === '/workspace/stores') { const user = await currentUser(env.DB, request); return user ? html(workspacePage(user, true)) : redirect('/login?portal=workspace'); }
    if (request.method === 'GET' && url.pathname === '/workspace/workflows') { const user = await currentUser(env.DB, request); return user ? html(renderWorkspace(user, pageShell, escapeHtml)) : redirect('/login?portal=workspace'); }
    const formationServicesResult = await formationServicesRoute(request, env, url);
    if (formationServicesResult) return formationServicesResult;
    const formationResult = await formationRoute(request, env, url);
    if (formationResult) return formationResult;
    if (url.pathname.startsWith('/api/auth/')) {
      try {
        if (request.method === 'POST' && url.pathname === '/api/auth/login') { const body = await readJson(request); const limit = await consumeAuthRateLimit(env.DB, request, 'login', body.email); if (!limit.allowed) return json({ error: 'RATE_LIMITED' }, 429, { 'retry-after': String(limit.retryAfter) }); const result = await logIn(env.DB, body.email, body.password); return json(result.body, result.status, result.cookie ? { 'set-cookie': result.cookie } : {}); }
        if (request.method === 'POST' && url.pathname === '/api/auth/signup') { const body = await readJson(request); const limit = await consumeAuthRateLimit(env.DB, request, 'signup', body.email); if (!limit.allowed) return json({ error: 'RATE_LIMITED' }, 429, { 'retry-after': String(limit.retryAfter) }); const result = await signUp(env.DB, body.email, body.password); return json(result.body, result.status, result.cookie ? { 'set-cookie': result.cookie } : {}); }
        if (request.method === 'POST' && url.pathname === '/api/auth/logout') { const result = await logOut(env.DB, request); const response = json(result.body, result.status); for (const cookie of result.cookies) response.headers.append('set-cookie', cookie); return response; }
        if (request.method === 'GET' && url.pathname === '/api/auth/me') return json({ user: await currentUser(env.DB, request) });
      } catch {
        return json({ error: 'AUTH_TEMPORARILY_UNAVAILABLE' }, 500);
      }
    }
    if (request.method === 'GET' && (url.pathname === '/control-center/' || url.pathname === '/control-center')) return html(pageShell('مركز تحكم قبس', `<header class="top"><div class="brand"><span class="mark">Q</span><span>مركز تحكم قبس</span></div><a href="/">بوابة Staging</a></header><main class="wrap"><section class="card"><div class="eyebrow">PUBLIC STAGING PREVIEW</div><span class="badge">معاينة عامة — بدون تسجيل دخول</span><h1 style="color:#081b36">مركز التحكم</h1><p>هذه واجهة معاينة عامة للـStaging فقط. لا توجد عمليات إدارية أو بيانات عملاء متصلة، ولا يُسمح باستخدامها للإنتاج.</p><div class="links"><a href="/health">Health</a><a href="/recovered-formation/studio/formation">تأسيس الشركات</a></div></section></main>`));
    const nativeCommerceResult = await nativeStoreCommerceRoute(request, env, url);
    if (nativeCommerceResult) return nativeCommerceResult;
    const commerceResult = await commerceRoute(request, env, url);
    if (commerceResult) return commerceResult;
    const platformResult = await platformRoute(request, env, url);
    if (platformResult) return platformResult;
    return new Response('Not Found', { status: 404, headers: { 'cache-control': 'no-store' } });
  }
};
export default worker;
