(()=>{
  const PORTAL='https://qabs-portal-ui-preview-20261204.httpsstagingqabs1store.workers.dev';
  const form=document.getElementById('qw-form'),next=document.getElementById('qw-next');
  const steps=[...form.querySelectorAll('.qw-step')];
  const button=document.createElement('button');
  button.type='button';button.className='btn btn-outline';button.hidden=true;button.textContent='مراجعة المسودة في لوحة التجربة';
  button.setAttribute('aria-label','نقل المواصفات الوهمية إلى لوحة التجربة لمراجعتها');
  next.parentElement.insertBefore(button,next);
  const status=document.createElement('p');status.setAttribute('role','status');status.style.cssText='padding:0 20px;margin:0;color:#664b19';
  next.parentElement.insertAdjacentElement('beforebegin',status);
  const sync=()=>{button.hidden=steps[steps.length-1].hidden;};
  new MutationObserver(sync).observe(steps[steps.length-1],{attributes:true,attributeFilter:['hidden']});sync();
  let target=null,timer=null;
  window.addEventListener('message',event=>{
    if (!target || event.source!==target || event.origin!==PORTAL || !event.data || Object.keys(event.data).length!==1 || event.data.type!=='qabs.preview.import.ready.v1')return;
    const f=new FormData(form),one=key=>String(f.get(key)||'').trim()||null,many=key=>f.getAll(key).map(v=>String(v));
    const payload={schemaVersion:1,name:one('name')||'',description:one('description')||'',designNotes:one('designNotes')||'',country:one('country')||'',kind:one('kind'),design:one('design'),domain:one('domain'),currency:one('currency'),products:many('products'),sources:many('sources'),payment:many('payment'),shipping:many('shipping')};
    target.postMessage({type:'qabs.preview.import.draft.v1',payload},PORTAL);
    clearTimeout(timer);target=null;status.textContent='فُتحت لوحة المراجعة في نافذة جديدة. احفظ المسودة هناك؛ لم يُفعّل دفع أو اشتراك.';
  });
  button.addEventListener('click',()=>{
    if(target && !target.closed){target.focus();return;}
    status.textContent='تُرسل المواصفات الوهمية للمراجعة فقط؛ لا تضع بيانات شخصية أو مالية.';
    target=window.open(PORTAL+'/#/workspace/import','_blank');
    if(!target){status.textContent='تعذر فتح نافذة المراجعة. اسمح بالنوافذ المنبثقة ثم حاول مجدداً.';return;}
    timer=setTimeout(()=>{target=null;status.textContent='لم تصل إشارة المراجعة. حاول مرة أخرى؛ اختياراتك ما زالت في النموذج.';},45000);
  });
})();
