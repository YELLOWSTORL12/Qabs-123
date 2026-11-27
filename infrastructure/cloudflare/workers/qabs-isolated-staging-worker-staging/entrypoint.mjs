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


function storesPage(user) {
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
  const navHtml = nav.map(([icon, label, href]) => `<a class="dash-nav-item${label === 'متاجري' ? ' active' : ''}" href="${href}"><span class="dash-icon" aria-hidden="true">${icon}</span><span>${label}</span></a>`).join('');
  const body = `<div class="qabs-dashboard stores-page">
  <header class="qabs-topbar"><nav aria-label="التنقل الرئيسي"><a href="/">الرئيسية</a><a href="/workspace">لوحة قبس</a><a href="/stores-v2/my-stores">لوحة المتاجر</a></nav></header>
  <header class="qabs-brandbar"><a class="qabs-brand" href="/" aria-label="قبس QABS"><b>قبس</b><span>|</span><b>QABS</b></a><button id="logout" class="qabs-logout" type="button">تسجيل الخروج</button></header>
  <div class="qabs-staging-alert"><b>بيئة اختبار قبس</b><span>— معاينة فقط — تسجيل الدخول والطلبات والدفع غير مفعّلة.</span></div>
  <main class="qabs-dashboard-main">
    <aside class="qabs-sidebar" aria-label="قائمة مساحة العمل"><div class="dash-side-title"><span>مساحة العمل</span><small>تجريبي</small></div><div class="dash-nav">${navHtml}</div><p class="dash-side-note">مساحة اختبار معزولة؛ لا تدخل بيانات حساسة.</p></aside>
    <section class="dash-content stores-content">
      <div class="dash-heading"><div><p class="dash-eyebrow">مساحة عمل تجريبية</p><h1>متاجري</h1><p class="dash-subtitle">إدارة المتاجر والمنتجات والطلبات من مكان واحد.</p></div><span class="dash-badge">Staging فقط</span></div>
      <div id="notice" class="dash-notice"><b>وضع التجربة:</b> الدفع غير مفعّل، وكل البيانات معزولة عن الإنتاج.</div>
      <section class="store-summary" aria-label="ملخص المتاجر"><div><span>المتاجر</span><strong id="stat-stores">—</strong></div><div><span>المنتجات</span><strong id="stat-products">—</strong></div><div><span>الطلبات</span><strong id="stat-orders">—</strong></div><div class="summary-note"><span>الحالة</span><strong>Staging معزول</strong></div></section>
      <section class="store-toolbar"><div><h2>المتاجر</h2><p>أنشئ مساحة متجر تجريبية وابدأ بإضافة منتجاتك.</p></div><button id="new-store" class="store-primary" type="button">+ متجر جديد</button></section>
      <section id="stores-list" class="store-grid" aria-live="polite"><div class="store-loading">جارٍ تحميل المتاجر...</div></section>
      <section id="store-detail" class="store-detail" hidden>
        <div class="store-detail-head"><div><p class="dash-eyebrow">المتجر المحدد</p><h2 id="selected-store-name">—</h2><p id="selected-store-meta" class="store-muted">—</p></div><button id="close-store" class="store-secondary" type="button">العودة للمتاجر</button></div>
        <div class="store-tabs" role="tablist"><button class="store-tab active" data-tab="products" type="button">المنتجات</button><button class="store-tab" data-tab="orders" type="button">الطلبات</button><button class="store-tab" data-tab="inventory" type="button">المخزون</button><button class="store-tab" data-tab="shopify" type="button">Shopify</button></div>
        <div id="tab-products" class="store-tab-panel"><div class="panel-head"><div><h3>منتجات المتجر</h3><p>إضافة منتجات اختبارية مع السعر والمخزون الأولي.</p></div><button id="new-product" class="store-primary" type="button">+ منتج</button></div><div id="products-list" class="table-wrap"><div class="store-loading">اختر متجرًا لعرض المنتجات.</div></div></div>
        <div id="tab-orders" class="store-tab-panel" hidden><div class="panel-head"><div><h3>طلبات المتجر</h3><p>الطلبات هنا للمعاينة فقط ولا تتضمن دفعًا حقيقيًا.</p></div></div><div id="orders-list" class="table-wrap"><div class="store-loading">اختر متجرًا لعرض الطلبات.</div></div></div>
        <div id="tab-inventory" class="store-tab-panel" hidden><div class="panel-head"><div><h3>المخزون</h3><p>تظهر أرصدة المخزون التجريبية عند توفر منتجات.</p></div></div><div class="empty-panel">سيتم تفعيل إدارة المواقع والكميات التفصيلية في المرحلة التالية من Staging.</div></div>
        <div id="tab-shopify" class="store-tab-panel" hidden><div class="connector-card"><div class="connector-icon">S</div><div><h3>ربط Shopify</h3><p>واجهة الربط جاهزة بصريًا، لكن الاتصال الفعلي متوقف حتى اعتماد بيانات متجر Shopify وصلاحياته. لن يتم تعديل أي متجر حقيقي من هذه الصفحة.</p><span class="connector-status">قيد التجهيز — Staging فقط</span></div></div></div>
      </section>
    </section>
  </main>
  <dialog id="store-dialog" class="store-dialog"><form method="dialog" id="store-form"><button class="dialog-close" value="cancel" aria-label="إغلاق">×</button><p class="dash-eyebrow">متجر تجريبي</p><h2>إنشاء متجر جديد</h2><label for="store-name">اسم المتجر</label><input id="store-name" name="name" maxlength="160" required placeholder="متجر قبس التجريبي"><label for="store-slug">المعرّف المختصر</label><input id="store-slug" name="slug" maxlength="80" pattern="[a-z0-9-]+" required placeholder="qabs-demo-store" dir="ltr"><p class="dialog-help">استخدم أحرفًا إنجليزية صغيرة وأرقامًا وشرطة فقط.</p><div class="dialog-actions"><button class="store-secondary" value="cancel" type="submit">إلغاء</button><button class="store-primary" value="default" type="submit">إنشاء المتجر</button></div></form></dialog>
  <dialog id="product-dialog" class="store-dialog"><form method="dialog" id="product-form"><button class="dialog-close" value="cancel" aria-label="إغلاق">×</button><p class="dash-eyebrow">منتج تجريبي</p><h2>إضافة منتج</h2><label for="product-name">اسم المنتج</label><input id="product-name" name="name" maxlength="160" required placeholder="خدمة تأسيس شركة"><label for="product-sku">رمز المنتج SKU</label><input id="product-sku" name="sku" maxlength="80" required placeholder="QABS-001" dir="ltr"><div class="form-two"><div><label for="product-price">السعر بالسنت</label><input id="product-price" name="price_cents" type="number" min="0" step="1" value="0" required dir="ltr"></div><div><label for="product-stock">المخزون</label><input id="product-stock" name="stock" type="number" min="0" step="1" value="0" required dir="ltr"></div></div><div class="dialog-actions"><button class="store-secondary" value="cancel" type="submit">إلغاء</button><button class="store-primary" value="default" type="submit">حفظ المنتج</button></div></form></dialog>
</div>`;
  const script = `<script>(()=>{const notice=document.querySelector('#notice'),list=document.querySelector('#stores-list'),detail=document.querySelector('#store-detail'),dialog=document.querySelector('#store-dialog'),productDialog=document.querySelector('#product-dialog'),storeForm=document.querySelector('#store-form'),productForm=document.querySelector('#product-form');let stores=[],selected=null;const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));const message=(text,kind='info')=>{notice.innerHTML=esc(text);notice.className='dash-notice '+kind};const api=async(path,options={})=>{const r=await window['fetch'](path,{credentials:'same-origin',...options,headers:{'content-type':'application/json',...(options.headers||{})}});let b={};try{b=await r.json()}catch{}if(!r.ok)throw new Error(b.error||'REQUEST_FAILED');return b};const money=c=>((Number(c||0)/100).toFixed(2)+' USD');const setStats=(products='—',orders='—')=>{document.querySelector('#stat-stores').textContent=stores.length;document.querySelector('#stat-products').textContent=products;document.querySelector('#stat-orders').textContent=orders};const renderStores=()=>{setStats();if(!stores.length){list.innerHTML='<div class="store-empty"><strong>لا توجد متاجر بعد</strong><span>أنشئ أول متجر تجريبي لبدء إضافة المنتجات.</span><button class="store-primary" type="button" id="empty-new-store">إنشاء متجر</button></div>';document.querySelector('#empty-new-store').onclick=()=>dialog.showModal();return}list.innerHTML=stores.map(s=>'<article class="store-card"><div class="store-card-top"><span class="store-status">'+esc(s.status==='draft'?'مسودة تجريبية':s.status)+'</span><span class="store-symbol">⌂</span></div><h3>'+esc(s.name)+'</h3><p class="store-slug">/'+esc(s.slug)+'</p><div class="store-card-bottom"><span>جاهز للإعداد</span><button class="store-secondary open-store" data-id="'+esc(s.id)+'" type="button">فتح المتجر</button></div></article>').join('');document.querySelectorAll('.open-store').forEach(btn=>btn.onclick=()=>selectStore(btn.dataset.id))};const selectStore=async id=>{selected=stores.find(s=>s.id===id);if(!selected)return;document.querySelector('#selected-store-name').textContent=selected.name;document.querySelector('#selected-store-meta').textContent='معرّف المتجر: /'+selected.slug+' · حالة: '+(selected.status==='draft'?'مسودة تجريبية':selected.status);list.hidden=true;detail.hidden=false;await loadProducts();await loadOrders()};const loadStores=async()=>{try{const b=await api('/api/platform/stores');stores=b.stores||[];renderStores()}catch(e){list.innerHTML='<div class="store-empty error-state">تعذر تحميل المتاجر. أعد تسجيل الدخول ثم حاول مرة أخرى.</div>';message('تعذر الاتصال بخدمة المتاجر.','error')}};const loadProducts=async()=>{const box=document.querySelector('#products-list');box.innerHTML='<div class="store-loading">جارٍ تحميل المنتجات...</div>';try{const b=await api('/api/platform/stores/'+encodeURIComponent(selected.id)+'/products');const products=b.products||[];document.querySelector('#stat-products').textContent=products.length;box.innerHTML=products.length?'<table><thead><tr><th>المنتج</th><th>SKU</th><th>السعر</th><th>المخزون</th></tr></thead><tbody>'+products.map(p=>'<tr><td><strong>'+esc(p.name)+'</strong></td><td dir="ltr">'+esc(p.sku)+'</td><td dir="ltr">'+money(p.priceCents)+'</td><td>'+esc(p.stock)+'</td></tr>').join('')+'</tbody></table>':'<div class="empty-panel">لا توجد منتجات. أضف أول منتج تجريبي.</div>'}catch(e){box.innerHTML='<div class="store-empty error-state">تعذر تحميل المنتجات.</div>'}};const loadOrders=async()=>{const box=document.querySelector('#orders-list');box.innerHTML='<div class="store-loading">جارٍ تحميل الطلبات...</div>';try{const b=await api('/api/platform/stores/'+encodeURIComponent(selected.id)+'/orders');const orders=b.orders||[];document.querySelector('#stat-orders').textContent=orders.length;box.innerHTML=orders.length?'<table><thead><tr><th>الحالة</th><th>البريد</th><th>الإجمالي</th><th>التاريخ</th></tr></thead><tbody>'+orders.map(o=>'<tr><td><span class="order-status">'+esc(o.status)+'</span></td><td dir="ltr">'+esc(o.customerEmail||'—')+'</td><td dir="ltr">'+money(o.totalCents)+'</td><td dir="ltr">'+esc(new Date(o.createdAt).toLocaleDateString('ar'))+'</td></tr>').join('')+'</tbody></table>':'<div class="empty-panel">لا توجد طلبات في هذا المتجر حتى الآن.</div>'}catch(e){box.innerHTML='<div class="store-empty error-state">تعذر تحميل الطلبات.</div>'}};document.querySelector('#new-store').onclick=()=>dialog.showModal();document.querySelector('#close-store').onclick=()=>{detail.hidden=true;list.hidden=false;selected=null};storeForm.addEventListener('submit',async e=>{if(e.submitter?.value==='cancel')return;e.preventDefault();const button=e.submitter;button.disabled=true;try{const b=await api('/api/platform/stores',{method:'POST',body:JSON.stringify({name:document.querySelector('#store-name').value,slug:document.querySelector('#store-slug').value})});dialog.close();storeForm.reset();stores.unshift(b.store);renderStores();message('تم إنشاء المتجر التجريبي بنجاح.','ok')}catch(err){message(err.message==='STORE_SLUG_EXISTS'?'المعرّف مستخدم من قبل. اختر معرّفًا آخر.':'تعذر إنشاء المتجر.','error')}finally{button.disabled=false}});document.querySelector('#new-product').onclick=()=>productDialog.showModal();productForm.addEventListener('submit',async e=>{if(e.submitter?.value==='cancel')return;e.preventDefault();const button=e.submitter;button.disabled=true;try{await api('/api/platform/stores/'+encodeURIComponent(selected.id)+'/products',{method:'POST',body:JSON.stringify({name:document.querySelector('#product-name').value,sku:document.querySelector('#product-sku').value,price_cents:Number(document.querySelector('#product-price').value),stock:Number(document.querySelector('#product-stock').value)})});productDialog.close();productForm.reset();await loadProducts();message('تمت إضافة المنتج التجريبي.','ok')}catch(err){message(err.message==='PRODUCT_SKU_EXISTS'?'رمز SKU مستخدم من قبل.':'تعذر إضافة المنتج.','error')}finally{button.disabled=false}});document.querySelectorAll('.store-tab').forEach(tab=>tab.onclick=()=>{document.querySelectorAll('.store-tab').forEach(x=>x.classList.toggle('active',x===tab));document.querySelectorAll('.store-tab-panel').forEach(x=>x.hidden=true);document.querySelector('#tab-'+tab.dataset.tab).hidden=false});document.querySelector('#logout').onclick=async()=>{await window['fetch']('/api/v1/auth/logout',{method:'POST',credentials:'same-origin'});location.href='/login?portal=workspace'};loadStores()})();</script>`;
  const css = `
.stores-content{padding-bottom:34px}.store-summary{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:9px;margin-top:14px}.store-summary>div{background:#fff;border:1px solid #e2e0da;border-radius:9px;padding:12px 14px;min-height:70px}.store-summary span{display:block;color:#8a949e;font-size:11px;margin-bottom:7px}.store-summary strong{display:block;color:#003f3d;font-size:19px}.store-summary .summary-note strong{font-size:12px;color:#9a6d19}.store-toolbar,.store-detail-head,.panel-head{display:flex;justify-content:space-between;align-items:center;gap:16px}.store-toolbar{background:#fff;border:1px solid #e2e0da;border-radius:10px;padding:16px 18px;margin-top:18px}.store-toolbar h2,.store-detail h2{margin:0;color:#173044;font-size:18px}.store-toolbar p,.panel-head p{margin:5px 0 0;color:#8a949e;font-size:12px;line-height:1.7}.store-primary,.store-secondary{width:auto!important;margin:0!important;border-radius:8px!important;min-height:44px;padding:10px 16px!important;font-size:13px!important;font-weight:800!important}.store-primary{background:#153f55!important;color:#fff!important}.store-secondary{background:#fff!important;color:#153f55!important;border:1px solid #d8dfe5!important}.store-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin-top:14px}.store-card{background:#fff;border:1px solid #e2e0da;border-radius:10px;padding:16px}.store-card-top,.store-card-bottom{display:flex;justify-content:space-between;align-items:center;gap:8px}.store-symbol{width:34px;height:34px;border-radius:9px;background:#f5f0e4;color:#b0832b;display:grid;place-items:center;font-size:20px}.store-status,.connector-status,.order-status{display:inline-block;color:#8c6a24;background:#fff6d9;border:1px solid #ecd18a;border-radius:999px;padding:4px 8px;font-size:10px;font-weight:700}.store-card h3{margin:16px 0 3px;color:#003f3d;font-size:17px}.store-slug{direction:ltr;text-align:right;color:#82909b;font-size:12px;margin:0}.store-card-bottom{border-top:1px solid #eee9df;margin-top:16px;padding-top:12px;color:#8a949e;font-size:11px}.store-card-bottom .store-secondary{min-height:36px!important;padding:7px 11px!important;font-size:11px!important}.store-empty,.empty-panel,.store-loading{background:#fff;border:1px dashed #dcd8ce;border-radius:10px;padding:26px;text-align:center;color:#8a949e;line-height:1.9;font-size:13px}.store-empty{grid-column:1/-1;display:flex;flex-direction:column;align-items:center;gap:8px}.store-empty strong{color:#173044;font-size:16px}.store-empty .store-primary{margin-top:5px!important}.error-state{color:#a03a32;border-style:solid;background:#fff6f5}.store-detail{background:#fff;border:1px solid #e2e0da;border-radius:10px;margin-top:18px;padding:18px}.store-detail-head{padding-bottom:15px;border-bottom:1px solid #eee9df}.store-muted{margin:6px 0 0;color:#8a949e;font-size:12px}.store-tabs{display:flex;gap:3px;border-bottom:1px solid #eee9df;margin:0 -4px;padding:12px 4px 0;overflow:auto}.store-tab{width:auto!important;margin:0!important;background:transparent!important;color:#687887!important;border:0!important;border-bottom:3px solid transparent!important;border-radius:0!important;padding:10px 14px!important;white-space:nowrap;font-size:13px!important}.store-tab.active{color:#003f3d!important;border-bottom-color:#d4a34d!important}.store-tab-panel{padding-top:18px}.panel-head{align-items:flex-start;margin-bottom:14px}.panel-head h3,.connector-card h3{margin:0;color:#173044;font-size:16px}.table-wrap{overflow:auto;border:1px solid #ece9e1;border-radius:8px}table{width:100%;border-collapse:collapse;font-size:12px;min-width:540px}th,td{text-align:right;padding:12px 13px;border-bottom:1px solid #eee9df;white-space:nowrap}th{color:#7a8790;background:#faf9f6;font-size:11px}td{color:#425767}tr:last-child td{border-bottom:0}.order-status{background:#edf4f7;border-color:#c8dbe4;color:#315c70}.connector-card{display:flex;gap:14px;align-items:flex-start;background:#f8f5ed;border:1px solid #e7dfce;border-radius:9px;padding:18px}.connector-card p{color:#7e8b97;font-size:13px;line-height:1.9;margin:9px 0 12px}.connector-icon{width:42px;height:42px;flex:0 0 42px;border-radius:10px;background:#153f55;color:#fff;display:grid;place-items:center;font-size:20px;font-weight:800}.store-dialog{border:1px solid #e2e0da;border-radius:14px;padding:0;background:#fff;color:#173044;max-width:430px;width:calc(100% - 30px);box-shadow:0 20px 80px #0b1e3a2a}.store-dialog::backdrop{background:#003f3d66}.store-dialog form{padding:24px}.store-dialog h2{margin:5px 0 20px;color:#003f3d;font-size:22px}.store-dialog label{display:block;color:#173044;font-size:13px;font-weight:700;margin:13px 0 6px}.store-dialog input{margin:0;border-radius:8px;padding:11px}.dialog-close{position:absolute;top:12px;left:12px;width:34px!important;height:34px!important;margin:0!important;padding:0!important;border:0!important;background:#f5f2eb!important;color:#687887!important;font-size:22px!important}.dialog-help{color:#8a949e;font-size:11px;line-height:1.7}.dialog-actions{display:flex;justify-content:flex-start;gap:9px;margin-top:20px}.dialog-actions button{width:auto!important;margin:0!important}.form-two{display:grid;grid-template-columns:1fr 1fr;gap:10px}@media(max-width:620px){.store-summary{grid-template-columns:repeat(2,minmax(0,1fr))}.store-summary>div{min-height:64px;padding:10px 11px}.store-summary strong{font-size:17px}.store-grid{grid-template-columns:1fr}.store-toolbar,.store-detail-head,.panel-head{align-items:stretch;flex-direction:column}.store-toolbar .store-primary,.panel-head .store-primary{align-self:flex-start}.store-detail{padding:14px}.store-dialog form{padding:21px 18px}.qabs-dashboard-main{grid-template-columns:150px minmax(0,1fr)}}
`;
  return pageShell('متاجري — لوحة قبس', body, script).replace('</style>', css + '</style>');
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
    if (request.method === 'GET' && url.pathname === '/stores-v2/my-stores') { const user = await authMe(request); return user ? html(storesPage(user)) : redirect('/login?portal=workspace'); }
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
