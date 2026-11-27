import { escapeHtml } from './portal-ui-utils.mjs';

const sections = [
  ['overview','الرئيسية','⌂'],['services','الخدمات','◇'],['requests','طلباتي','▤'],
  ['documents','مستنداتي','▧'],['subscriptions','اشتراكاتي','◷'],['invoices','الفواتير','▤'],
  ['credits','رصيد قبس AI','✳'],['support','الدعم الفني','?'],['team','فريق العمل','♧'],['profile','حسابي','◎']
];

export function portalWorkspacePage(user) {
  const email = escapeHtml(user.email);
  const nav = sections.map(([id,label,icon],i)=>`<button class="nav-item ${i===0?'active':''}" data-page="${id}"><span>${icon}</span>${label}</button>`).join('');
  const body = `<div class="portal">
    <aside class="sidebar" id="sidebar"><a class="brand" href="/workspace"><span class="brand-mark">Q</span><span>قبس <small>منصة الأعمال الرقمية</small></span></a>
      <div class="side-label">مساحة العميل</div><nav>${nav}</nav>
      <div class="side-bottom"><div class="secure"><i></i><span>بيئة اختبار معزولة</span></div><button id="logout" class="logout">↪ تسجيل الخروج</button></div>
    </aside>
    <main class="main"><header class="bar"><button id="menu" class="menu" aria-label="القائمة">☰</button><div><span class="crumb">مساحة العمل</span><b id="page-title">الرئيسية</b></div><div class="bar-actions"><span class="stage">STAGING</span><div class="avatar">${email.slice(0,1).toUpperCase()}</div></div></header>
      <section class="content"><div class="welcome"><div><span class="kicker">QABS DIGITAL WORKSPACE</span><h1 id="welcome-title">أهلاً بك في قبس</h1><p>كل خدمات أعمالك وطلباتك في مساحة واحدة.</p></div><div class="welcome-mark">ق</div></div>
      <div id="page-content">
        <div class="stats"><article><span>الطلبات النشطة</span><strong>—</strong><small>ستظهر بعد ربط الطلبات</small></article><article><span>المستندات</span><strong>—</strong><small>ملفاتك في مكان واحد</small></article><article><span>رصيد قبس AI</span><strong>—</strong><small>الرصيد غير متصل بعد</small></article><article><span>الفواتير المستحقة</span><strong>—</strong><small>لا توجد بيانات مالية تجريبية</small></article></div>
        <div class="section-head"><div><h2>ابدأ من خدمات قبس</h2><p>اختر الخدمة المناسبة لنشاطك التجاري.</p></div></div>
        <div class="service-grid">
          <article class="service"><span class="service-icon">▣</span><h3>تأسيس الشركات</h3><p>تأسيس LLC وC-Corp وUK LTD وخدمات EIN.</p><button data-page="services">استعراض الخدمات ←</button></article>
          <article class="service"><span class="service-icon">⌘</span><h3>الامتثال والتجديد</h3><p>متابعة التقارير السنوية والوكيل المسجل.</p><button data-page="services">استعراض الخدمات ←</button></article>
          <article class="service"><span class="service-icon">◇</span><h3>بوابات الدفع</h3><p>تجهيز متطلبات الحسابات التجارية وبوابات الدفع.</p><button data-page="services">استعراض الخدمات ←</button></article>
          <article class="service"><span class="service-icon">✳</span><h3>حلول قبس الرقمية</h3><p>الهوية والتطوير والتسويق وحلول الذكاء الاصطناعي.</p><button data-page="services">استعراض الخدمات ←</button></article>
        </div>
        <div class="notice"><b>تنبيه بيئة الاختبار</b><span>هذه واجهة Staging. عرض الواجهة لا يعني تفعيل الطلبات أو الدفع أو رفع المستندات.</span></div>
      </div></section>
    </main>
  </div>`;
  const style = `<style>
  :root{--navy:#081b36;--navy2:#102b4d;--gold:#c99b3b;--ink:#18263b;--muted:#718096;--line:#e7ecf2;--bg:#f4f6fa}
  *{box-sizing:border-box}body{margin:0;background:var(--bg);font-family:Arial,"Noto Sans Arabic",sans-serif;color:var(--ink)}
  .portal{min-height:100vh;display:grid;grid-template-columns:260px 1fr}.sidebar{background:var(--navy);color:#fff;padding:25px 17px;display:flex;flex-direction:column;min-height:100vh}
  .brand{display:flex;align-items:center;gap:12px;color:#fff;text-decoration:none;font-size:21px;font-weight:800;padding:5px 8px 30px}.brand small{display:block;font-size:11px;color:#aebbd0;font-weight:400;margin-top:4px}.brand-mark{width:42px;height:42px;border:1px solid var(--gold);color:var(--gold);border-radius:13px;display:grid;place-items:center;font-size:23px}
  .side-label{font-size:11px;color:#8fa1b9;padding:0 12px 12px}.sidebar nav{display:grid;gap:5px}.nav-item{border:0;background:transparent;color:#c5d0df;text-align:right;border-radius:10px;padding:12px;display:flex;align-items:center;gap:12px;font-size:14px;cursor:pointer}.nav-item span{width:20px;text-align:center;color:#d8b15d;font-size:17px}.nav-item:hover,.nav-item.active{background:#ffffff16;color:#fff}.nav-item.active{box-shadow:inset -3px 0 var(--gold)}
  .side-bottom{margin-top:auto}.secure{display:flex;align-items:center;gap:8px;padding:13px 10px;color:#b8c6d8;font-size:11px;border-top:1px solid #ffffff20}.secure i{width:7px;height:7px;border-radius:50%;background:#e0b34f}.logout{width:100%;border:1px solid #ffffff30;background:transparent;color:#fff;border-radius:9px;padding:11px;cursor:pointer}
  .main{min-width:0}.bar{height:76px;background:#fff;border-bottom:1px solid var(--line);display:flex;align-items:center;justify-content:space-between;padding:0 34px}.crumb{display:block;color:#8b98aa;font-size:11px;margin-bottom:4px}.bar b{font-size:15px;color:var(--navy)}.bar-actions{display:flex;align-items:center;gap:15px}.stage{font-size:10px;font-weight:800;letter-spacing:1px;background:#fff4d8;color:#8a6419;padding:7px 10px;border-radius:20px}.avatar{width:36px;height:36px;border-radius:50%;display:grid;place-items:center;background:#e9eef5;color:var(--navy);font-weight:700}.menu{display:none}
  .content{max-width:1280px;margin:auto;padding:32px}.welcome{background:linear-gradient(110deg,#0a203e,#17385d);border-radius:18px;padding:29px 34px;color:#fff;display:flex;justify-content:space-between;align-items:center;overflow:hidden}.kicker{font-size:10px;letter-spacing:1.5px;color:#e2bd69;font-weight:700}.welcome h1{font-size:27px;margin:10px 0}.welcome p{margin:0;color:#c5d2e2;font-size:14px}.welcome-mark{font-size:100px;color:#ffffff18;font-weight:800}
  .stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin:22px 0 30px}.stats article,.service{background:#fff;border:1px solid var(--line);border-radius:14px;padding:18px}.stats span,.stats small{display:block;color:var(--muted);font-size:12px}.stats strong{display:block;font-size:27px;color:var(--navy);margin:12px 0 5px}.stats small{font-size:10px}
  .section-head{margin-bottom:14px}.section-head h2{font-size:19px;color:var(--navy);margin:0 0 6px}.section-head p{font-size:12px;color:var(--muted);margin:0}.service-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px}.service-icon{width:39px;height:39px;border-radius:11px;background:#fff6e4;color:#a87920;display:grid;place-items:center;font-size:19px}.service h3{font-size:15px;color:var(--navy);margin:16px 0 8px}.service p{font-size:12px;line-height:1.8;color:var(--muted);min-height:43px}.service button{border:0;background:transparent;color:#9a711f;padding:8px 0;font-weight:700;cursor:pointer;font-size:12px}
  .notice{margin-top:22px;padding:14px 17px;border:1px solid #f0dfb8;background:#fff9ec;border-radius:12px;color:#765a20;font-size:12px;display:flex;gap:10px;flex-wrap:wrap}.notice span{color:#8b7751}
  .placeholder{background:#fff;border:1px solid var(--line);border-radius:14px;padding:26px;margin-top:18px}.placeholder h2{color:var(--navy);margin-top:0}.placeholder p{color:var(--muted);line-height:1.8}
  @media(max-width:1000px){.stats{grid-template-columns:repeat(2,1fr)}.service-grid{grid-template-columns:repeat(2,1fr)}}
  @media(max-width:700px){.portal{display:block}.sidebar{position:fixed;z-index:5;right:-275px;top:0;width:260px;transition:right .2s}.sidebar.open{right:0}.bar{height:65px;padding:0 16px;justify-content:flex-start;gap:13px}.menu{display:block;border:0;background:#f0f3f7;border-radius:8px;padding:9px 11px}.bar-actions{margin-right:auto}.content{padding:18px 14px}.welcome{padding:23px}.welcome h1{font-size:22px}.welcome-mark{font-size:65px}.stats{gap:9px}.stats article{padding:13px}.service-grid{grid-template-columns:1fr}.service p{min-height:0}}
  </style>`;
  const script = `<script>(()=>{const titles={overview:'الرئيسية',services:'الخدمات',requests:'طلباتي',documents:'مستنداتي',subscriptions:'اشتراكاتي',invoices:'الفواتير',credits:'رصيد قبس AI',support:'الدعم الفني',team:'فريق العمل',profile:'حسابي'};const root=document.querySelector('#page-content');function open(id){document.querySelectorAll('[data-page]').forEach(x=>x.classList.toggle('active',x.dataset.page===id));document.querySelector('#page-title').textContent=titles[id]||titles.overview;if(id==='overview'){location.hash='';location.reload();return}root.innerHTML='<div class="placeholder"><h2>'+titles[id]+'</h2><p>تم تجهيز قسم الواجهة. ربط البيانات والعمليات بهذا القسم يتم عبر خدمات Staging المعزولة بعد اختبار صلاحيات الخادم.</p><div class="notice"><b>غير متصل بعد</b><span>لا يتم عرض بيانات وهمية أو تنفيذ عمليات مالية في هذه المرحلة.</span></div></div>';location.hash=id}document.addEventListener('click',e=>{const b=e.target.closest('[data-page]');if(b)open(b.dataset.page)});document.querySelector('#menu').addEventListener('click',()=>document.querySelector('#sidebar').classList.toggle('open'));document.querySelector('#logout').addEventListener('click',async()=>{await fetch('/api/auth/logout',{method:'POST'});location.href='/login?portal=workspace'});const initial=location.hash.slice(1);if(titles[initial])open(initial)})();</script>`;
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>مساحة عمل قبس</title>${style}</head><body>${body}${script}</body></html>`;
}
