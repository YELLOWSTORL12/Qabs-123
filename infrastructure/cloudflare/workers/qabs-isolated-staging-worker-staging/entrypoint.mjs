import {
  currentUser,
  logIn,
  logOut,
  signUp,
  sessionCookie,
  consumeAuthRateLimit
} from './auth.mjs';
import { platformRoute } from './platform.mjs';
import { commerceRoute } from './commerce.mjs';
import { nativeStoreCommerceRoute } from './native-store-commerce.mjs';
import { formationServicesRoute } from './formation-services.mjs';
import {
  EXPECTED_D1_NAME,
  EXPECTED_D1_UUID,
  EXPECTED_R2_BUCKET,
  EXPECTED_WORKER_NAME,
  assertIsolatedRuntime
} from './manifest-guard.mjs';

export function diagnosticPayload() {
  return {
    status: 'ok', environment: 'staging', worker: EXPECTED_WORKER_NAME,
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

const AUTH_UPSTREAM = 'https://qabs-auth-staging-20261115.qabs1store.workers.dev';
const AUTH_PATHS = new Set([
  '/api/v1/auth/signup',
  '/api/v1/auth/login',
  '/api/v1/auth/me',
  '/api/v1/auth/logout',
  '/api/v1/auth/verify-email',
  '/api/v1/auth/verification/resend'
]);

async function authProxy(request, url) {
  if (!AUTH_PATHS.has(url.pathname)) return null;
  const headers = new Headers(request.headers);
  headers.set('origin', 'https://staging.qabs1.store');
  headers.delete('host');
  headers.delete('content-length');
  const init = { method: request.method, headers, redirect: 'manual' };
  if (request.method !== 'GET' && request.method !== 'HEAD') init.body = await request.arrayBuffer();
  const upstream = await fetch(new Request(`${AUTH_UPSTREAM}${url.pathname}${url.search}`, init));
  const responseHeaders = new Headers(upstream.headers);
  responseHeaders.set('cache-control', 'no-store');
  return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
}

async function authMe(request) {
  const meUrl = new URL('/api/v1/auth/me', request.url);
  const response = await authProxy(new Request(meUrl, { method: 'GET', headers: request.headers }), meUrl);
  if (!response || !response.ok) return null;
  try {
    const payload = await response.json();
    return payload.user || null;
  } catch {
    return null;
  }
}

async function readJson(request) {
  try {
    const body = await request.json();
    return body && typeof body === 'object' ? body : {};
  } catch { return {}; }
}

function pageShell(title, body, script = '') {
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>
:root{color-scheme:light;--navy:#003f3d;--navy2:#153f55;--gold:#d4a34d;--ink:#173044;--muted:#64778a;--line:#e5e1d8;--paper:#f7f4ec}*{box-sizing:border-box}body{margin:0;font-family:Arial,"Noto Sans Arabic",sans-serif;color:var(--ink);background:var(--paper)}a{color:inherit}.top{height:66px;background:var(--navy);color:#fff;display:flex;align-items:center;justify-content:space-between;padding:0 clamp(18px,5vw,72px)}.brand{display:flex;gap:10px;align-items:center;font-weight:700}.mark{width:34px;height:34px;border:2px solid var(--gold);border-radius:11px;display:grid;place-items:center;color:var(--gold)}.top a{text-decoration:none;color:#dfe8f5;font-size:14px}.wrap{max-width:1080px;margin:0 auto;padding:clamp(38px,8vw,88px) 20px}.card{max-width:520px;margin:0 auto;background:#fff;border:1px solid var(--line);border-radius:24px;padding:clamp(24px,5vw,46px);box-shadow:0 20px 60px #0b1e3a12}.eyebrow{color:var(--gold);font-weight:700;font-size:13px;letter-spacing:.04em}.badge{display:inline-block;background:#fff3cf;color:#76540d;border:1px solid #e6c46a;border-radius:999px;padding:6px 11px;font-size:12px;font-weight:700;margin:8px 0}.hero h1{color:var(--navy);font-size:clamp(29px,5vw,46px);line-height:1.2;margin:12px 0}.hero p{color:var(--muted);line-height:1.8}.label{display:block;color:var(--navy);font-size:14px;font-weight:700;margin:22px 0 8px}input{width:100%;border:1px solid #cfd7e2;border-radius:12px;padding:14px;font-size:16px;direction:ltr;text-align:left}input:focus{outline:3px solid #c99b3b44;border-color:var(--gold)}button{width:100%;border:0;border-radius:12px;padding:14px;font-size:16px;font-weight:700;cursor:pointer;background:var(--navy);color:white;margin-top:22px}button.secondary{background:#eef2f7;color:var(--navy)}button:disabled{opacity:.65;cursor:wait}.notice{border-radius:12px;padding:12px 14px;margin:16px 0;line-height:1.6;font-size:14px}.info{background:#fff8e7;color:#725419}.error{background:#fff0f0;color:#9f2727}.ok{background:#edf9f1;color:#17653a}.meta{color:var(--muted);font-size:13px;line-height:1.7}.links{display:flex;justify-content:space-between;gap:12px;margin-top:20px;font-size:13px;color:var(--muted)}.links a{text-decoration:none}.workspace{max-width:900px;margin:auto}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:16px;margin-top:24px}.tile{background:#fff;border:1px solid var(--line);border-radius:18px;padding:20px}.tile h2{font-size:17px;color:var(--navy);margin-top:0}.tile p{color:var(--muted);line-height:1.7;font-size:14px}.row{display:flex;align-items:center;justify-content:space-between;gap:12px}.row button{width:auto;margin:0;padding:10px 16px;font-size:14px}
</style></head><body>${body}${script}</body></html>`;
}

function loginPage() {
  const body = `<header class="top"><div class="brand"><span class="mark">Q</span><span>قبس الرقمية</span></div><a href="/">الصفحة الرئيسية</a></header><main class="wrap"><section class="card"><div class="hero"><div class="eyebrow">QABS DIGITAL PORTAL</div><h1>مرحبًا بعودتك</h1><p>سجّل الدخول إلى مساحة أعمالك لمتابعة الخدمات والطلبات بطريقة أوضح.</p></div><div id="notice" class="notice info">بيئة Staging للاختبار فقط — لا تستخدم بيانات حساسة.</div><form id="login"><label class="label" for="email">البريد الإلكتروني</label><input id="email" name="email" type="email" autocomplete="username" required><label class="label" for="password">كلمة المرور</label><input id="password" name="password" type="password" autocomplete="current-password" minlength="12" required><button id="submit" type="submit">تسجيل الدخول</button></form><div class="links"><a href="/register">إنشاء حساب جديد</a><a href="/verify">تفعيل الحساب</a></div><div class="links"><a href="/">العودة للرئيسية</a><span>جلسة آمنة مؤقتة</span></div><p class="meta">لا يتم تفعيل الدفع أو تنفيذ الطلبات من خلال هذه النسخة. الحسابات هنا مخصصة لاختبار المصادقة وعزل الصلاحيات.</p></section></main>`;
  const script = `<script>(()=>{const form=document.querySelector('#login'),emailInput=document.querySelector('#email'),passwordInput=document.querySelector('#password'),notice=document.querySelector('#notice'),submit=document.querySelector('#submit');const message=(text,kind='info')=>{notice.textContent=text;notice.className='notice '+kind};form.addEventListener('submit',async e=>{e.preventDefault();submit.disabled=true;message('جارٍ التحقق من بيانات الدخول...');const email=emailInput.value,password=passwordInput.value,payload={email:emailInput.value,password:passwordInput.value};try{const r=await window['fetch']('/api/v1/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload)});let b={};try{b=await r.json()}catch{}if(!r.ok)throw new Error(b.error||'LOGIN_FAILED');location.href='/workspace'}catch(err){const messages={INVALID_CREDENTIALS_OR_UNVERIFIED_ACCOUNT:'بيانات الدخول غير صحيحة أو لم يتم تفعيل البريد بعد.',TOO_MANY_ATTEMPTS:'تم تجاوز عدد المحاولات؛ حاول لاحقًا.',ORIGIN_NOT_ALLOWED:'مصدر الطلب غير مسموح.'};message(messages[err.message]||'تعذر تسجيل الدخول.','error')}finally{submit.disabled=false}})})();</script>`;
  return pageShell('تسجيل الدخول إلى قبس', body, script);
}

function registerPage() {
  const body = `<header class="top"><div class="brand"><span class="mark">Q</span><span>قبس الرقمية</span></div><a href="/login">تسجيل الدخول</a></header><main class="wrap"><section class="card"><div class="hero"><div class="eyebrow">QABS DIGITAL PORTAL</div><h1>إنشاء حساب</h1><p>أنشئ حسابًا تجريبيًا معزولًا. لن يتم فتح جلسة قبل تفعيل بريدك الإلكتروني.</p></div><div id="notice" class="notice info">سيصلك رمز من ٦ أرقام صالح لمدة ١٠ دقائق.</div><form id="register"><label class="label" for="fullName">الاسم الكامل</label><input id="fullName" type="text" autocomplete="name" minlength="2" maxlength="100" required><label class="label" for="companyName">اسم الشركة أو مساحة العمل</label><input id="companyName" type="text" autocomplete="organization" maxlength="120"><label class="label" for="email">البريد الإلكتروني</label><input id="email" type="email" autocomplete="email" required><label class="label" for="password">كلمة المرور</label><input id="password" type="password" autocomplete="new-password" minlength="12" maxlength="128" required><button id="submit" type="submit">إنشاء الحساب وإرسال الرمز</button></form><div class="links"><a href="/login">لديك حساب؟ تسجيل الدخول</a><a href="/verify">لدي رمز تفعيل</a></div><p class="meta">استخدم بيانات اختبار اصطناعية فقط. لا تضع بيانات عملاء حقيقية في Staging.</p></section></main>`;
  const script = `<script>(()=>{const form=document.querySelector('#register'),notice=document.querySelector('#notice'),submit=document.querySelector('#submit');const message=(text,kind='info')=>{notice.textContent=text;notice.className='notice '+kind};form.addEventListener('submit',async e=>{e.preventDefault();submit.disabled=true;message('جارٍ إنشاء الحساب وإرسال رمز التفعيل...');const email=document.querySelector('#email').value.trim();try{const r=await window['fetch']('/api/v1/auth/signup',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({fullName:document.querySelector('#fullName').value,companyName:document.querySelector('#companyName').value,email,password:document.querySelector('#password').value})});let b={};try{b=await r.json()}catch{}if(!r.ok)throw new Error(b.error||'SIGNUP_FAILED');if(b.emailVerification!=='sent'){message('تم إنشاء الحساب، لكن تعذر إرسال رمز التفعيل. تحقق من إعداد البريد ثم أعد المحاولة.','error');return}location.href='/verify?email='+encodeURIComponent(email)}catch(err){const messages={INVALID_SIGNUP_INPUT:'تحقق من الاسم وكلمة المرور والبريد الإلكتروني.',TOO_MANY_ATTEMPTS:'تم تجاوز عدد المحاولات؛ حاول لاحقًا.'};message(messages[err.message]||'تعذر إنشاء الحساب.','error')}finally{submit.disabled=false}})})();</script>`;
  return pageShell('إنشاء حساب قبس', body, script);
}

function verifyPage(email = '') {
  const body = `<header class="top"><div class="brand"><span class="mark">Q</span><span>قبس الرقمية</span></div><a href="/login">تسجيل الدخول</a></header><main class="wrap"><section class="card"><div class="hero"><div class="eyebrow">EMAIL VERIFICATION</div><h1>تفعيل البريد الإلكتروني</h1><p>أدخل رمز التفعيل المكوّن من ٦ أرقام الذي أرسلناه إلى بريدك.</p></div><div id="notice" class="notice info">الرمز صالح لمدة ١٠ دقائق ويُستخدم مرة واحدة.</div><form id="verify"><label class="label" for="email">البريد الإلكتروني</label><input id="email" type="email" autocomplete="email" required value="${escapeHtml(email)}"><label class="label" for="code">رمز التفعيل</label><input id="code" type="text" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" required><button id="submit" type="submit">تفعيل الحساب</button></form><button id="resend" class="secondary" type="button">إعادة إرسال الرمز</button><div class="links"><a href="/register">إنشاء حساب</a><a href="/login">العودة للدخول</a></div><p class="meta">مهلة إعادة الإرسال ٦٠ ثانية، وبعد ٥ محاولات خاطئة يلزم طلب رمز جديد.</p></section></main>`;
  const script = `<script>(()=>{const form=document.querySelector('#verify'),email=document.querySelector('#email'),code=document.querySelector('#code'),notice=document.querySelector('#notice'),submit=document.querySelector('#submit'),resend=document.querySelector('#resend');const message=(text,kind='info')=>{notice.textContent=text;notice.className='notice '+kind};async function post(path,payload){const r=await window['fetch'](path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload)});let b={};try{b=await r.json()}catch{}if(!r.ok)throw new Error(b.error||'REQUEST_FAILED');return b}form.addEventListener('submit',async e=>{e.preventDefault();submit.disabled=true;try{await post('/api/v1/auth/verify-email',{email:email.value,code:code.value});message('تم تفعيل الحساب. يمكنك تسجيل الدخول الآن.','ok');setTimeout(()=>location.href='/login',900)}catch(err){const messages={INVALID_VERIFICATION_CODE:'رمز التفعيل غير صحيح.',INVALID_OR_EXPIRED_VERIFICATION_CODE:'الرمز منتهي أو غير صالح.',VERIFICATION_ATTEMPTS_EXCEEDED:'تم تجاوز عدد المحاولات؛ اطلب رمزًا جديدًا.',INVALID_EMAIL:'أدخل بريدًا صحيحًا.'};message(messages[err.message]||'تعذر تفعيل الحساب.','error')}finally{submit.disabled=false}});resend.addEventListener('click',async()=>{resend.disabled=true;try{const b=await post('/api/v1/auth/verification/resend',{email:email.value});message('تم طلب إرسال رمز جديد. انتظر ٦٠ ثانية قبل المحاولة التالية.','ok');if(b.retryAfter)message('انتظر '+b.retryAfter+' ثانية قبل إعادة الإرسال.','info')}catch(err){message(err.message==='VERIFICATION_COOLDOWN'?'لم تنتهِ مهلة الانتظار بعد.':'تعذر إعادة إرسال الرمز.','error')}finally{setTimeout(()=>resend.disabled=false,60000)}})})();</script>`;
  return pageShell('تفعيل حساب قبس', body, script);
}

function workspacePage(user) {
  const roleLabels = { customer: 'عميل', admin: 'مسؤول', super_admin: 'مسؤول أعلى', support_agent: 'دعم', compliance_officer: 'امتثال' };
  const roleLabel = roleLabels[user?.role] || 'عميل';
  const nav = [
    ['▦', 'نظرة عامة', '/workspace'],
    ['▤', 'الطلبات', '/workspace/orders'],
    ['◇', 'المستندات', '/workspace/documents'],
    ['⌂', 'تأسيس الشركات', '/company-formation'],
    ['＋', 'طلب خدمة', '/service-requests'],
    ['▭', 'الاشتراكات والفواتير', '/workspace/billing'],
    ['✧', 'قبس AI والأرصدة', '/workspace/credits'],
    ['▣', 'العملات الرقمية', '/workspace/crypto'],
    ['◯', 'الدعم', '/workspace/support'],
    ['⚙', 'الإعدادات', '/workspace/settings'],
    ['▤', 'إدارة طلبات الخدمات', '/workspace/service-requests'],
    ['▱', 'متاجري', '/stores-v2/my-stores']
  ];
  const navHtml = nav.map(([icon, label, href], index) => `<a class="dash-nav-item${index === 0 ? ' active' : ''}" href="${href}"><span class="dash-icon" aria-hidden="true">${icon}</span><span>${label}</span></a>`).join('');
  const body = `<div class="qabs-dashboard">
  <header class="qabs-topbar"><nav aria-label="التنقل الرئيسي"><a href="/">الرئيسية</a><a href="/workspace">لوحة قبس</a><a href="/stores-v2/my-stores">لوحة المتاجر</a></nav></header>
  <header class="qabs-brandbar"><a class="qabs-brand" href="/" aria-label="قبس QABS"><b>قبس</b><span>|</span><b>QABS</b></a><button id="logout" class="qabs-logout" type="button">تسجيل الخروج</button></header>
  <div class="qabs-staging-alert"><b>بيئة اختبار قبس</b><span>— معاينة فقط — تسجيل الدخول والطلبات والدفع غير مفعّلة.</span></div>
  <main class="qabs-dashboard-main">
    <aside class="qabs-sidebar" aria-label="قائمة مساحة العمل"><div class="dash-side-title"><span>مساحة العمل</span><small>تجريبي</small></div><div class="dash-nav">${navHtml}</div><p class="dash-side-note">مساحة اختبار معزولة؛ لا تدخل بيانات حساسة.</p></aside>
    <section class="dash-content">
      <div class="dash-heading"><div><p class="dash-eyebrow">مساحة عمل تجريبية</p><h1>نظرة عامة</h1><p class="dash-subtitle">معاينة فقط · الدور: ${escapeHtml(roleLabel)} · معزولة</p></div><span class="dash-badge">بيئة تجريبية</span></div>
      <p class="dash-intro">تابع خدماتك ومتاجرك وطلباتك من مكان واحد.</p>
      <div class="dash-notice"><b>هذه بيئة اختبار معزولة.</b> استخدم بيانات اصطناعية فقط لتجربة الخدمات غير مفعّلة.</div>
      <section class="dash-welcome"><h2>مرحبًا بك في لوحة قبس</h2><p>ابدأ بإدارة متجر أو تقديم طلب خدمة. لا تُعرض بيانات حقيقية في المعاينة.</p><div class="dash-actions"><a href="/stores-v2/my-stores">متاجري</a><a href="/service-requests">طلب خدمة</a><a href="/company-formation">تأسيس الشركات</a></div></section>
    </section>
  </main>
</div>`;
  const script = `<script>document.querySelector('#logout').addEventListener('click',async()=>{await window['fetch']('/api/v1/auth/logout',{method:'POST',credentials:'same-origin'});location.href='/login?portal=workspace'});</script>`;
  return pageShell('لوحة قبس', body, script).replace('</style>', `
.qabs-dashboard{min-height:100vh;background:#f7f4ec;color:#173044}.qabs-topbar{height:76px;background:#003f3d;border-bottom:4px solid #0dc4d1;color:#fff;display:flex;align-items:center;justify-content:center}.qabs-topbar nav{display:flex;gap:34px;align-items:center}.qabs-topbar a{color:#08c2d1;font-size:15px;font-weight:700;text-decoration:underline;text-underline-offset:4px}.qabs-brandbar{height:74px;background:#fff;display:flex;align-items:center;justify-content:space-between;padding:0 30px;border-bottom:1px solid #f0eee8}.qabs-brand{display:flex;gap:8px;align-items:center;color:#173044;text-decoration:none;font-size:16px}.qabs-brand span{color:#1b3b4e;font-weight:400}.qabs-logout{width:auto!important;margin:0!important;padding:11px 16px!important;background:#fff!important;color:#617284!important;border:1px solid #e4e7e9!important;border-radius:12px!important;font-size:14px!important;font-weight:700!important}.qabs-staging-alert{background:#003f3d;color:#fff;padding:10px 20px;text-align:center;font-size:13px;line-height:1.7}.qabs-staging-alert b{color:#e0b354}.qabs-dashboard-main{max-width:980px;margin:0 auto;padding:22px 18px 56px;display:grid;grid-template-columns:150px minmax(0,1fr);gap:10px;align-items:start;direction:rtl}.dash-content{direction:rtl;min-width:0;padding:0 6px}.qabs-sidebar{direction:rtl;background:#fff;border:1px solid #e3e0d8;border-radius:10px;padding:12px 7px 11px;min-width:0;box-shadow:0 1px 2px rgba(0,0,0,.02)}.dash-side-title{display:flex;align-items:center;justify-content:space-between;padding:0 8px 9px;border-bottom:1px solid #eee9df;color:#173044;font-size:13px;font-weight:800}.dash-side-title small{color:#97783d;font-size:11px;font-weight:500}.dash-nav{display:flex;flex-direction:column;gap:2px;padding-top:7px}.dash-nav-item{display:flex;flex-direction:row;align-items:center;gap:7px;min-height:36px;padding:7px 6px;border-radius:6px;color:#294356;text-decoration:none;font-size:12px;font-weight:700;white-space:nowrap}.dash-nav-item:hover,.dash-nav-item.active{background:#f5f0e4;color:#173044}.dash-icon{width:19px;text-align:center;color:#294356;font-size:18px;line-height:1}.dash-nav-item.active .dash-icon{color:#b0832b}.dash-side-note{border-top:1px solid #eee9df;margin:10px 5px 0;padding:11px 3px 0;color:#8a9295;font-size:10px;line-height:1.6}.dash-heading{display:flex;align-items:flex-start;justify-content:space-between;gap:14px;padding:3px 0 7px}.dash-eyebrow{margin:0 0 1px;color:#a47a2a;font-size:13px}.dash-heading h1{margin:0;color:#003f3d;font-size:28px;line-height:1.25}.dash-subtitle{margin:7px 0 0;color:#7e8b97;font-size:12px}.dash-badge{margin-top:12px;border:1px solid #e9be55;background:#fff6d9;color:#9a6d19;border-radius:999px;padding:7px 12px;font-size:11px;white-space:nowrap}.dash-intro{margin:25px 0 18px;color:#687887;font-size:14px;line-height:1.8}.dash-notice{background:#f0ede3;border:1px solid #e4ddce;border-radius:8px;padding:13px 14px;margin-bottom:24px;color:#716b60;font-size:13px;line-height:1.8}.dash-notice b{color:#98752c}.dash-welcome{background:#fff;border:1px solid #e2e0da;border-radius:10px;padding:20px 22px;min-height:170px}.dash-welcome h2{margin:0 0 12px;color:#173044;font-size:19px}.dash-welcome p{margin:0;color:#8a949e;font-size:13px;line-height:1.9}.dash-actions{display:flex;flex-wrap:wrap;gap:10px;margin-top:22px}.dash-actions a{display:inline-flex;align-items:center;justify-content:center;min-height:44px;background:#153f55;color:#fff;border-radius:8px;padding:9px 16px;text-decoration:none;font-size:13px;font-weight:800}.dash-actions a:hover{background:#003f3d}@media(max-width:520px){.qabs-topbar nav{gap:22px}.qabs-topbar a{font-size:13px}.qabs-brandbar{height:67px;padding:0 16px}.qabs-dashboard-main{padding:22px 8px 42px;grid-template-columns:150px minmax(0,1fr);gap:8px}.dash-content{padding:0 2px}.dash-heading{display:block}.dash-badge{display:inline-block;margin-top:12px}.dash-heading h1{font-size:25px}.dash-intro{margin-top:20px;font-size:13px}.dash-welcome{padding:16px 14px}.dash-actions{gap:9px}.dash-actions a{padding:8px 12px;font-size:12px}.qabs-staging-alert{font-size:12px;padding:9px 10px}.qabs-topbar nav{gap:18px}}
</style>`);
}


const worker = {
  async fetch(request, env) {
    try { assertIsolatedRuntime(env); } catch (error) { return json({ status: 'blocked', error: error.message }, 500); }
    const url = new URL(request.url);
    if (request.method === 'GET' && (url.pathname === '/health' || url.pathname === '/diagnostic')) return json(diagnosticPayload());
    if (AUTH_PATHS.has(url.pathname)) {
      try { return await authProxy(request, url); } catch { return json({ error: 'AUTH_UPSTREAM_UNAVAILABLE' }, 503); }
    }
    if (request.method === 'GET' && url.pathname === '/') return html(pageShell('قبس الرقمية — Staging', `<header class="top"><div class="brand"><span class="mark">Q</span><span>قبس الرقمية</span></div><a href="/login?portal=workspace">تسجيل الدخول</a></header><main class="wrap"><section class="card"><div class="eyebrow">QABS STAGING</div><span class="badge">تجريبي — غير مفعّل للإنتاج</span><h1 style="color:#081b36">بوابة قبس الرقمية</h1><p>نسخة اختبار معزولة للمصادقة والرحلة الأساسية. لا معاملات مالية أو بيانات إنتاج.</p><a href="/login?portal=workspace"><button type="button">فتح صفحة الدخول</button></a><div class="links"><a href="/health">Health</a><a href="/control-center/">مركز التحكم</a></div></section></main>`));
    if (request.method === 'GET' && url.pathname === '/login') return html(loginPage());
    if (request.method === 'GET' && url.pathname === '/register') return html(registerPage());
    if (request.method === 'GET' && (url.pathname === '/verify' || url.pathname === '/verify-email')) return html(verifyPage(url.searchParams.get('email') || ''));
    if (request.method === 'GET' && url.pathname === '/workspace') { const user = await authMe(request); return user ? html(workspacePage(user)) : redirect('/login?portal=workspace'); }
    const formationServicesResult = await formationServicesRoute(request, env, url);
    if (formationServicesResult) return formationServicesResult;
    if (url.pathname.startsWith('/api/auth/')) {
      if (request.method === 'POST' && !isSameOrigin(request)) return json({ error: 'ORIGIN_NOT_ALLOWED' }, 403);
      try {
        if (request.method === 'POST' && url.pathname === '/api/auth/login') { const body = await readJson(request); const limit = await consumeAuthRateLimit(env.DB, request, 'login', body.email); if (!limit.allowed) return json({ error: 'RATE_LIMITED' }, 429, { 'retry-after': String(limit.retryAfter) }); const result = await logIn(env.DB, body.email, body.password); return json(result.body, result.status, result.cookie ? { 'set-cookie': result.cookie } : {}); }
        if (request.method === 'POST' && url.pathname === '/api/auth/signup') { const body = await readJson(request); const limit = await consumeAuthRateLimit(env.DB, request, 'signup', body.email); if (!limit.allowed) return json({ error: 'RATE_LIMITED' }, 429, { 'retry-after': String(limit.retryAfter) }); const result = await signUp(env.DB, body.email, body.password); return json(result.body, result.status, result.cookie ? { 'set-cookie': result.cookie } : {}); }
        if (request.method === 'POST' && url.pathname === '/api/auth/logout') { const result = await logOut(env.DB, request); return json(result.body, result.status, { 'set-cookie': result.cookie }); }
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
