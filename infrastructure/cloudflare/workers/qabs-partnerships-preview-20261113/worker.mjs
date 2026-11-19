import { currentUser, logIn, signUp, logOut } from './auth.mjs';
import { partnershipsRoute } from './partnerships.mjs';
const DB_ID='a14876e3-0569-4f55-a0c2-862e5f6200f4';
const json=(v,s=200,h={})=>new Response(JSON.stringify(v),{status:s,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store',...h}});
const html=(v)=>new Response(v,{headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','content-security-policy':"default-src 'self'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"}});
const shell=(body)=>html('<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>قبس | معاينة الشراكات</title><style>*{box-sizing:border-box}body{margin:0;background:#f5f7fa;color:#172338;font-family:Arial,sans-serif}.top{background:#081b36;color:white;padding:18px 6%;display:flex;justify-content:space-between}.top a{color:#f0d69b}.box{max-width:760px;margin:6vh auto;background:white;padding:30px;border-radius:20px;box-shadow:0 15px 50px #081b3612}h1{color:#081b36}p{line-height:1.8;color:#657286}label{display:block;margin:16px 0 7px;font-weight:bold}input{width:100%;padding:13px;border:1px solid #ccd5e1;border-radius:10px;font-size:16px}button{width:100%;padding:14px;margin-top:18px;border:0;border-radius:10px;background:#081b36;color:white;font-size:16px;cursor:pointer}.notice{padding:12px;background:#fff7e4;border-radius:10px;margin:15px 0}.badge{background:#fff3cf;color:#76540d;border-radius:30px;padding:7px 12px;font-size:12px}</style><header class="top"><b>QABS | قبس الرقمية</b><span class="badge">Staging مستقل</span></header>'+body+'</html>');
export default {async fetch(request,env){
 if(env.QABS_STAGING_ENV!=='staging'||env.QABS_STAGING_D1_UUID!==DB_ID||!env.DB||Object.keys(env).some(k=>!['DB','QABS_STAGING_ENV','QABS_STAGING_D1_UUID'].includes(k))) return json({error:'ISOLATION_GUARD_BLOCKED'},500);
 const u=new URL(request.url),origin=request.headers.get('origin');
 if(origin&&origin!==u.origin)return json({error:'ORIGIN_NOT_ALLOWED'},403);
 if(request.method==='GET'&&u.pathname==='/health')return json({status:'ok',environment:'staging',service:'partnerships-preview',database:'dedicated-empty-d1',serviceBindings:'none',payments:'disabled'});
 if(request.method==='GET'&&u.pathname==='/')return shell('<main class="box"><span class="badge">معاينة مستقلة — لا إنتاج</span><h1>برنامج الشراكات — قبس</h1><p>بوابة تجريبية لتقديم طلبات الشراكة ومتابعتها ومراجعتها. لا توجد مدفوعات أو تفعيل شراكات تلقائي.</p><p><a href="/login">تسجيل الدخول أو إنشاء حساب تجريبي</a></p><p>استخدم بيانات تجريبية فقط ولا تستخدم كلمة مرورك الأساسية.</p></main>');
 if(request.method==='GET'&&u.pathname==='/login')return shell('<main class="box"><h1>تسجيل الدخول</h1><p>أنشئ حساباً تجريبياً أو سجّل الدخول. كلمة المرور 12 حرفاً على الأقل.</p><div id="n" class="notice">لا تستخدم كلمة مرورك الحقيقية.</div><form id="f"><label>البريد الإلكتروني</label><input id="email" type="email" required><label>كلمة المرور</label><input id="password" type="password" minlength="12" maxlength="128" required><button>تسجيل الدخول</button></form><button id="signup">إنشاء حساب تجريبي</button><script>const f=document.querySelector("#f"),n=document.querySelector("#n");async function go(path){const r=await fetch(path,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({email:email.value,password:password.value})});const b=await r.json();if(!r.ok)throw Error(b.error||"تعذر إكمال العملية");location.href="/workspace"}f.onsubmit=async e=>{e.preventDefault();try{await go("/api/auth/login")}catch(x){n.textContent="تعذر الدخول: "+x.message}};document.querySelector("#signup").onclick=async()=>{try{await go("/api/auth/signup")}catch(x){n.textContent="تعذر إنشاء الحساب: "+x.message}}</script></main>');
 if(request.method==='GET'&&u.pathname==='/workspace'){const user=await currentUser(env.DB,request);if(!user)return new Response(null,{status:302,headers:{location:'/login','cache-control':'no-store'}});return shell('<main class="box"><span class="badge">حساب Staging</span><h1>مساحة العمل</h1><p>تم تسجيل الدخول: '+String(user.email).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))+'</p><p><a href="/partnerships">تقديم طلب شراكة ومتابعته ←</a></p>'+(user.role==='super_admin'?'<p><a href="/partnerships/admin">إدارة طلبات الشراكة ←</a></p>':'')+'<form method="post" action="/api/auth/logout"><button>تسجيل الخروج</button></form></main>')}
 if(u.pathname.startsWith('/api/auth/')){
  if(request.method!=='POST')return json({error:'METHOD_NOT_ALLOWED'},405);
  let b={};try{b=await request.json()}catch{}
  try{
   let r;
   if(u.pathname==='/api/auth/login')r=await logIn(env.DB,b.email,b.password);
   else if(u.pathname==='/api/auth/signup')r=await signUp(env.DB,b.email,b.password);
   else if(u.pathname==='/api/auth/logout')r=await logOut(env.DB,request);
   else return json({error:'NOT_FOUND'},404);
   return json(r.body,r.status,r.cookie?{'set-cookie':r.cookie}:{});
  }catch{return json({error:'AUTH_TEMPORARILY_UNAVAILABLE'},500)}
 }
 const result=await partnershipsRoute(request,env,u);
 if(result)return result;
 return json({error:'NOT_FOUND'},404);
}};
