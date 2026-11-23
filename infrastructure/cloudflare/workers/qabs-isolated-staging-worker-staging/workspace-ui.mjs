export function renderWorkspace(user, pageShell, escapeHtml) {
  const isAdmin = Array.isArray(user.roles) && (user.roles.includes('admin') || user.roles.includes('super_admin'));
  const body = '<header class="top"><div class="brand"><span class="mark">Q</span><span>مساحة عمل قبس</span></div><button id="logout" type="button" style="width:auto;margin:0;padding:10px 16px;background:#fff;color:#081b36">تسجيل الخروج</button></header>' +
    '<main class="wrap workspace"><div class="eyebrow">QABS STAGING WORKSPACE</div><h1 style="color:#081b36">مرحبًا ' + escapeHtml(user.email) + '</h1><p class="meta">الدور: ' + escapeHtml(user.role) + ' · بيئة اختبار معزولة، ولا توجد مدفوعات حقيقية.</p>' +
    '<section class="tile"><h2>إرسال طلب خدمة</h2><p>أرسل متطلباتك للمراجعة. الإرسال لا يعني شراء الخدمة أو بدء التنفيذ.</p><form id="service-request-form"><label class="label" for="request-kind">الخدمة</label><select id="request-kind" required><option value="">اختر الخدمة</option><option value="company_formation">تأسيس شركة</option><option value="compliance">الامتثال والتجديد</option><option value="store_creation">إنشاء متجر</option><option value="payment_setup">إعداد الدفع</option><option value="branding">الهوية التجارية</option><option value="development">التطوير</option><option value="marketing">التسويق</option><option value="consulting">الاستشارات</option></select><label class="label" for="request-details">تفاصيل الطلب</label><textarea id="request-details" rows="5" maxlength="12000" required style="width:100%;padding:12px;border:1px solid #cfd7e2;border-radius:12px"></textarea><button id="request-submit" type="submit">إرسال للمراجعة</button></form><div id="request-notice" class="notice info" aria-live="polite">طلباتك تظهر أدناه بعد تحميلها من الخادم.</div></section>' +
    '<section class="tile"><div class="row"><h2>طلباتي</h2><button id="requests-refresh" type="button" class="secondary">تحديث</button></div><div id="customer-requests" aria-live="polite">جارٍ تحميل الطلبات…</div></section>' +
    (isAdmin ? '<section class="tile"><div class="row"><h2>إدارة طلبات العملاء</h2><button id="admin-refresh" type="button" class="secondary">تحديث</button></div><div id="admin-requests" aria-live="polite">جارٍ تحميل قائمة الإدارة…</div></section>' : '') +
    '<section class="grid"><article class="tile"><span class="badge">معزول</span><h2>المستندات</h2><p>لا يتم عرض مستندات حسابات أخرى.</p></article><article class="tile"><span class="badge">قيد الإعداد</span><h2>المتاجر</h2><p>إدارة المتاجر والمنتجات والطلبات التجارية ضمن مرحلة العمل التالية.</p></article></section></main>';
  const script = `<script>(() => {
    const el = id => document.getElementById(id);
    const show = (node, message, kind='info') => { if(node){node.textContent=message;node.className='notice '+kind;} };
    async function api(path, options={}) {
      const response = await fetch(path, { credentials:'same-origin', cache:'no-store', ...options, headers:{'content-type':'application/json', ...(options.headers||{})} });
      let data={}; try { data=await response.json(); } catch {}
      if(!response.ok) throw Object.assign(new Error(data.error||'REQUEST_FAILED'), {status:response.status});
      return data;
    }
    const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    const statusLabel = value => ({submitted:'مرسل',in_review:'قيد المراجعة',approved:'مقبول',rejected:'مرفوض',closed:'مغلق',draft:'مسودة'}[value]||value);
    async function loadCustomerRequests(){
      const box=el('customer-requests'); box.textContent='جارٍ تحميل الطلبات…';
      try { const data=await api('/api/platform/requests'); box.replaceChildren();
        if(!data.requests?.length){box.textContent='لا توجد طلبات حتى الآن.';return;}
        for(const item of data.requests){const card=document.createElement('article');card.className='tile';const title=document.createElement('h3');title.textContent=item.kind;const meta=document.createElement('p');meta.textContent='رقم الطلب: '+item.id+' · الحالة: '+statusLabel(item.status)+' · آخر تحديث: '+item.updatedAt;const details=document.createElement('p');details.textContent=JSON.stringify(item.payload||{});card.append(title,meta,details);box.append(card);}
      } catch(error){box.textContent=error.status===401?'انتهت الجلسة. سجّل الدخول مجدداً.':'تعذر تحميل الطلبات من الخادم.';}
    }
    async function loadAdminRequests(){
      const box=el('admin-requests'); if(!box)return; box.textContent='جارٍ تحميل قائمة الإدارة…';
      try { const data=await api('/api/platform/admin/requests'); box.replaceChildren();
        if(!data.requests?.length){box.textContent='لا توجد طلبات.';return;}
        for(const item of data.requests){const card=document.createElement('article');card.className='tile';const title=document.createElement('h3');title.textContent=item.kind+' — '+(item.tenantName||item.tenantId);const meta=document.createElement('p');meta.textContent=(item.customerEmail||'')+' · '+item.id+' · '+statusLabel(item.status);const select=document.createElement('select');select.setAttribute('aria-label','حالة الطلب');for(const value of ['submitted','in_review','approved','rejected','closed']){const option=document.createElement('option');option.value=value;option.textContent=statusLabel(value);option.selected=value===item.status;select.append(option);}const button=document.createElement('button');button.type='button';button.textContent='حفظ الحالة';button.onclick=async()=>{button.disabled=true;try{await api('/api/platform/admin/requests/'+encodeURIComponent(item.id)+'/status',{method:'POST',body:JSON.stringify({status:select.value})});await loadAdminRequests();await loadCustomerRequests();}catch{alert('تعذر تحديث الحالة؛ تحقق من الصلاحيات والاتصال.');}finally{button.disabled=false;}};card.append(title,meta,select,button);box.append(card);}
      } catch(error){box.textContent=error.status===403?'لا تملك صلاحية إدارة الطلبات.':'تعذر تحميل قائمة الإدارة.';}
    }
    el('service-request-form').addEventListener('submit',async event=>{event.preventDefault();const button=el('request-submit'),notice=el('request-notice');button.disabled=true;show(notice,'جارٍ إرسال الطلب…');
      try {const kind=el('request-kind').value,details=el('request-details').value.trim();const result=await api('/api/platform/requests',{method:'POST',body:JSON.stringify({kind,attempt_id:crypto.randomUUID(),payload:{details}})});show(notice,'تم حفظ الطلب رقم '+result.request.id+' وحالته '+statusLabel(result.request.status),'ok');el('request-details').value='';await loadCustomerRequests();if(el('admin-requests'))await loadAdminRequests();}
      catch(error){show(notice,error.status===401?'سجّل الدخول مجدداً.':'تعذر إرسال الطلب. حاول مرة أخرى.','error');}
      finally{button.disabled=false;}
    });
    el('requests-refresh').addEventListener('click',loadCustomerRequests);
    if(el('admin-refresh'))el('admin-refresh').addEventListener('click',loadAdminRequests);
    el('logout').addEventListener('click',async()=>{await fetch('/api/auth/logout',{method:'POST',credentials:'same-origin'});location.href='/login?portal=workspace';});
    loadCustomerRequests(); if(el('admin-requests'))loadAdminRequests();
  })();</script>`;
  return pageShell('مساحة عمل قبس', body, script);
}
