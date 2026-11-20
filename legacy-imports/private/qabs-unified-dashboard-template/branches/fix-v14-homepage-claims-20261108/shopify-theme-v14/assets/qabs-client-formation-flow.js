(() => {
  'use strict';
  function init(root) {
    if(root.dataset.initialized)return;root.dataset.initialized='true';
    const cfg=JSON.parse(root.querySelector('[data-flow-config]').textContent);
    const form=root.querySelector('[data-flow-form]'),steps=[...root.querySelectorAll('[data-step]')];
    const status=root.querySelector('[data-flow-status]'),next=root.querySelector('[data-next]'),prev=root.querySelector('[data-prev]'),save=root.querySelector('[data-save]'),pay=root.querySelector('[data-checkout]');
    let step=0,token='',widget,people=0,busy=false,savedId='',fingerprint='',key='',savedData,eligible=false;
    const value=n=>String(form.elements.namedItem(n)?.value||'').trim();
    const message=(text,error=false)=>{status.textContent=text;status.style.color=error?'#a52828':'';};
    const money=cents=>new Intl.NumberFormat('ar',{style:'currency',currency:cfg.currency||'USD'}).format(cents/100);
    function conditionals(){
      const pairs=[['[data-mailing]',!form.elements.mailingSame.checked],['[data-agent]',value('agentMode')==='own'],['[data-ein]',value('ein')==='foreign']];
      for(const [selector,on]of pairs){const box=form.querySelector(selector);box.hidden=!on;for(const el of box.querySelectorAll('input')){el.required=on;el.disabled=!on;}}
    }
    function addPerson(){
      if(people>=3)return;const i=++people,box=document.createElement('div');box.className='qc-person';box.dataset.person=String(i);
      box.innerHTML=`<h3>المسؤول ${i}</h3><div class="qc-grid"><label>النوع<select name="personType${i}"><option value="person">شخص</option><option value="company">شركة</option></select></label><label>الاسم الكامل / اسم الشركة *<input name="personName${i}" maxlength="120" required></label><label>الصفة *<select name="personRole${i}" required><option value="member">مالك / عضو</option><option value="manager">مدير</option><option value="owner-manager">مالك ومدير</option></select></label><label>العنوان المستقل *<input name="personAddress${i}" maxlength="180" required></label><label>الدولة *<input name="personCountry${i}" maxlength="80" required></label></div>`;
      form.querySelector('[data-people]').append(box);form.querySelector('[data-add-person]').disabled=people>=3;
    }
    function validate(index){conditionals();for(const el of steps[index].querySelectorAll('input,select,textarea'))if(!el.disabled&&!el.checkValidity()){el.reportValidity();return false;}return true;}
    function data(){const d=Object.fromEntries([...new FormData(form)].filter(([k])=>!['website','cf-turnstile-response','consent','scopeConsent'].includes(k)));d.mailingSame=form.elements.mailingSame.checked;d.entity='LLC';d.paymentRoute='Shopify';return d;}
    function summary(d){
      const state=cfg.states[d.state]?.label||'تحتاج مساعدة في اختيار الولاية';
      return ['الخدمة: تأسيس LLC','مسار التحصيل: Shopify فقط','الولاية: '+state,'اسم الشركة: '+d.companyName,'الاسم البديل: '+(d.alternativeName||'لم يُحدد'),'النشاط: '+d.activity,'العنوان الرئيسي: '+[d.principalStreet,d.principalCity,d.principalRegion,d.principalPostal,d.principalCountry].filter(Boolean).join('، '),'العنوان البريدي: '+(d.mailingSame?'مطابق للرئيسي':[d.mailingStreet,d.mailingCity,d.mailingRegion,d.mailingPostal,d.mailingCountry].filter(Boolean).join('، ')),'إدارة الشركة: '+({'member-managed':'الأعضاء','manager-managed':'المديرون',review:'تحتاج مراجعة'}[d.management]),'الوكيل: '+(d.agentMode==='own'?[d.agentName,d.agentAddress].join(' — '):'طلب عرض منفصل للوكيل'),'EIN: '+({no:'غير مطلوب',foreign:'مسؤول أجنبي دون SSN — خدمة إضافية',review:'تحتاج مراجعة'}[d.ein]),...Array.from({length:people},(_,i)=>'مسؤول '+(i+1)+': '+[d['personType'+(i+1)],d['personName'+(i+1)],d['personRole'+(i+1)],d['personAddress'+(i+1)],d['personCountry'+(i+1)]].join(' | '))].join('\n');
    }
    function quote(d){
      const fee=cfg.states[d.state];const reasons=[];
      if(!cfg.approved)reasons.push('نطاق الخدمة والتكلفة النهائية لم يُعتمدا للدفع في هذا المعالج.');
      if(!cfg.feeDate)reasons.push('مراجعة الرسوم الحكومية غير معتمدة بتاريخ.');
      if(!cfg.base.id||!cfg.base.available)reasons.push('منتج أتعاب الخدمة غير متاح للدفع.');
      if(!fee?.id||!fee.available)reasons.push('رسوم الولاية غير متاحة للتحصيل؛ ليست صفراً.');
      if(d.agentMode!=='own')reasons.push('توفير الوكيل المسجل يحتاج عرضاً منفصلاً.');
      if(d.management==='review'||d.tax==='review'||d.urgency==='review'||d.complexOwnership==='yes')reasons.push('خياراتك تحتاج مراجعة نطاق وأهلية.');
      if(d.ein==='review'||(d.ein==='foreign'&&(!cfg.ein.id||!cfg.ein.available)))reasons.push('خدمة EIN تحتاج مراجعة.');
      const total=cfg.base.price+(d.ein==='foreign'?cfg.ein.price:0)+(fee?.available?fee.price:0);
      return {ready:reasons.length===0,total,fee,reasons};
    }
    function prices(host,d){const q=quote(d);host.replaceChildren();const line=t=>{const p=document.createElement('p');p.textContent=t;host.append(p);};
      line('أتعاب الكتالوج الحالية: '+(cfg.base.id?money(cfg.base.price):'غير متاحة')+' — مرجع فقط حتى اعتماد التسعير.');
      if(d.ein==='foreign')line('خدمة EIN الإضافية في الكتالوج: '+(cfg.ein.id?money(cfg.ein.price):'تحتاج مراجعة'));
      line('رسوم الولاية: '+(q.fee?.available?money(q.fee.price):'تحتاج اعتماداً — ليست صفراً'));
      line('الإجمالي النهائي: '+(q.ready?money(q.total):'غير معتمد؛ يلزم عرض وفاتورة Shopify بعد المراجعة.'));
      if(!q.ready)line(q.reasons.join('\n'));return q;
    }
    function show(index){step=index;steps.forEach((box,i)=>box.hidden=i!==step);root.querySelectorAll('.qc-steps li').forEach((li,i)=>i===step?li.setAttribute('aria-current','step'):li.removeAttribute('aria-current'));prev.hidden=step===0||step===5;next.hidden=step>=4;root.querySelector('[data-nav]').hidden=step===5;if(step===4){root.querySelector('[data-summary]').textContent=summary(data());prices(root.querySelector('[data-prices]'),data());renderTurnstile();}steps[step].querySelector('h2').focus();}
    function renderTurnstile(){if(widget!==undefined)return;if(window.turnstile){widget=window.turnstile.render(root.querySelector('[data-turnstile]'),{sitekey:'0x4AAAAAAFTkFI2JfY58y99G',size:'flexible',callback:t=>{token=t;},'expired-callback':()=>token='','error-callback':()=>{token='';message('تعذر التحقق الأمني؛ لم يُرسل الطلب.',true);}});return;}if(!document.querySelector('script[src*="challenges.cloudflare.com/turnstile/"]')){const s=document.createElement('script');s.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';s.async=true;s.onerror=()=>message('تعذر تحميل التحقق الأمني؛ حاول لاحقاً.',true);document.head.append(s);}setTimeout(()=>{if(step===4)renderTurnstile();},600);}
    next.addEventListener('click',()=>{if(validate(step))show(step+1);});prev.addEventListener('click',()=>show(Math.max(0,step-1)));
    form.querySelector('[data-add-person]').addEventListener('click',addPerson);form.addEventListener('change',conditionals);form.addEventListener('submit',e=>{e.preventDefault();if(step<4&&validate(step))show(step+1);});
    save.addEventListener('click',async()=>{
      if(busy||savedId)return;for(let i=0;i<=4;i++)if(!validate(i)){show(i);return;}
      if(!token){message('أكمل التحقق الأمني قبل حفظ الطلب.',true);renderTurnstile();return;}
      const d=data(),q=quote(d),payload={name:d.customerName,email:d.email,phone:d.phone,type:'تأسيس LLC — رحلة Shopify',message:'طلب تأسيس LLC — غير مدفوع.\n'+summary(d)+'\nالاختيارات التفصيلية:\n'+JSON.stringify(d)+'\nالدفع: '+(q.ready?'قابل للانتقال إلى السلة بعد حفظ الطلب.':'يتطلب عرض Shopify بعد المراجعة.'),consent:true,website:value('website')};
      if(payload.message.length>5000){message('البيانات تتجاوز حد الحفظ. اختصر النشاط والعناوين أو تواصل للمراجعة.',true);return;}
      const fp=JSON.stringify(payload);if(fingerprint!==fp){fingerprint=fp;key=crypto.randomUUID();}payload.turnstileToken=token;busy=true;save.disabled=true;message('جارٍ حفظ الطلب. لا تغلق الصفحة.');
      try{const r=await fetch('https://qabs-forms.qabs1store.workers.dev/api/requests',{method:'POST',mode:'cors',credentials:'omit',headers:{'Content-Type':'application/json','Idempotency-Key':key},body:JSON.stringify(payload),signal:AbortSignal.timeout(25000)});const result=await r.json();if(!r.ok||!result.ok||!/^QABS-[A-F0-9]+$/.test(result.requestId||''))throw Object.assign(Error('Save failed'),{code:result.error});savedId=result.requestId;savedData=d;eligible=q.ready;root.querySelector('[data-reference]').textContent='رقم الطلب: '+savedId;prices(root.querySelector('[data-final-prices]'),d);pay.hidden=!eligible;root.querySelector('[data-payment-pending]').hidden=eligible;show(5);message('تم حفظ الطلب. لم يُنفذ دفع أو تقديم حكومي.');}
      catch(e){message(({rate_limited:'وصلت إلى حد الإرسال؛ حاول لاحقاً.',verification_failed:'التحقق الأمني لم ينجح؛ حاول مجدداً.'})[e.code]||'لم نتلق تأكيد الحفظ. بياناتك باقية في الصفحة؛ أعد المحاولة بنفس الطلب لتجنب التكرار.',true);token='';if(widget!==undefined&&window.turnstile)window.turnstile.reset(widget);}
      finally{busy=false;save.disabled=!!savedId;}
    });
    pay.addEventListener('click',async()=>{
      if(busy||!savedId||!eligible)return;const q=quote(savedData);if(!q.ready){message('يلزم اعتماد الرسوم قبل الدفع.',true);return;}busy=true;pay.disabled=true;message('جارٍ تجهيز سلة Shopify؛ لم يحدث دفع بعد.');
      const props={'مرجع طلب قبس':savedId,'الخدمة':'تأسيس LLC','الولاية':cfg.states[savedData.state].label,'نطاق الدفع':'أتعاب الخدمة ورسوم الولاية المدرجة بالسلة فقط'};
      const expected=[{id:cfg.base.id,quantity:1,properties:props},{id:q.fee.id,quantity:1,properties:props}];if(savedData.ein==='foreign')expected.push({id:cfg.ein.id,quantity:1,properties:props});
      try{const prefix=window.Shopify?.routes?.root||'/';const r=await fetch(prefix+'cart.js',{credentials:'same-origin'});if(!r.ok)throw Error('Cart read failed');const cart=await r.json();const found=cart.items.filter(i=>i.properties?.['مرجع طلب قبس']===savedId);const matching=found.length===expected.length&&expected.every(e=>found.some(i=>i.variant_id===e.id&&i.quantity===1));if(found.length&&!matching)throw Error('Ambiguous previous cart attempt; inspect cart');if(!matching){const add=await fetch(prefix+'cart/add.js',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({items:expected}),signal:AbortSignal.timeout(20000)});if(!add.ok)throw Error('Cart add failed');}window.location.assign(prefix+'cart');}
      catch(e){message('لم نؤكد تجهيز السلة. الطلب محفوظ؛ افتح السلة للتحقق قبل إعادة المحاولة. لم نؤكد دفعاً.',true);pay.disabled=false;busy=false;}
    });
    addPerson();conditionals();
  }
  const prepare=()=>document.querySelectorAll('[data-qabs-client-flow]').forEach(init);
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',prepare);else prepare();document.addEventListener('shopify:section:load',prepare);
})();
