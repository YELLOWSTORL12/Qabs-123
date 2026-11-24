export function storeWorkspacePage(user) {
  const email = String(user?.email || '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
  const body = `
<header class="top"><div class="brand"><span class="mark">Q</span><span>مساحة عمل قبس</span></div><nav><a href="/workspace">مساحة العمل</a>　<a href="/workspace/stores#dash-stores">المتاجر</a>　<button id="logout" type="button" style="width:auto;margin:0;padding:9px 14px;background:#fff;color:#081b36">تسجيل الخروج</button></nav></header>
<main class="wrap workspace" id="dash-stores">
  <div class="eyebrow">QABS DIGITAL · STORES</div><h1 style="color:#081b36">إدارة المتاجر</h1>
  <p class="meta">مرحبًا ${email} — أنشئ متاجرك كمسودات، وأدر المنتجات والطلبات المسجلة لكل متجر.</p>
  <div class="notice info">بيئة Staging تجريبية. إنشاء المتجر والمنتجات يحفظ بيانات فعلية في قاعدة Staging؛ لا يوجد نشر أو تحصيل مدفوعات أو ربط نطاقات.</div>
  <section class="tile"><div class="row"><h2>متاجري</h2><button id="reload" type="button" class="secondary">تحديث القائمة</button></div><div id="stores" aria-live="polite">جارٍ تحميل المتاجر…</div></section>
  <section class="tile" style="margin-top:18px"><h2>إنشاء متجر جديد</h2><form id="create-store"><label class="label" for="store-name">اسم المتجر</label><input id="store-name" maxlength="160" required placeholder="اسم متجرك"><button id="create-submit" type="submit">حفظ كمسودة</button></form><p class="meta">يُنشأ المتجر بحالة مسودة. لا يتم شراء نطاق أو تفعيل الدفع أو نشر المتجر.</p></section>
  <section class="tile" id="store-detail" hidden style="margin-top:18px"><div class="row"><h2 id="detail-title">تفاصيل المتجر</h2><button id="back" class="secondary" type="button">العودة للمتاجر</button></div><div class="grid"><div><h3>المنتجات</h3><div id="products">اختر متجرًا لعرض المنتجات.</div><form id="create-product"><label class="label" for="product-name">اسم المنتج</label><input id="product-name" maxlength="160" required><label class="label" for="product-sku">رمز SKU</label><input id="product-sku" maxlength="80" required><label class="label" for="product-price">السعر (بالوحدة الصغرى للعملة)</label><input id="product-price" type="number" min="0" step="1" required><label class="label" for="product-stock">الكمية</label><input id="product-stock" type="number" min="0" max="100000000" step="1" value="0" required><button type="submit">إضافة المنتج كمسودة</button></form></div><div><h3>الطلبات</h3><div id="orders">جارٍ تحميل الطلبات…</div><p class="meta">عرض الطلبات فقط. لا يتم إنشاء دفعات أو تحصيل أموال.</p></div></div></section>
  <p class="links"><a href="/workspace">العودة إلى مساحة العمل</a><a href="/health">حالة بيئة Staging</a></p>
</main>`;
  const script = `<script>
(()=> {
 const $=id=>document.getElementById(id), stores=$('stores'), detail=$('store-detail');
 let selected=null, busy=false;
 const node=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e};
 const message=(target,text,kind='meta')=>{target.replaceChildren(node('p',text,kind))};
 async function api(path,method='GET',payload){
   const response=await fetch(path,{method,credentials:'same-origin',cache:'no-store',headers:payload?{'content-type':'application/json'}:{},...(payload?{body:JSON.stringify(payload)}:{})});
   const data=await response.json().catch(()=>({error:'INVALID_RESPONSE'}));
   if(!response.ok)throw new Error(data.error||'REQUEST_FAILED');
   return data;
 }
 function errorText(error){
   const map={AUTH_REQUIRED:'انتهت الجلسة؛ سجّل الدخول مجددًا.',FORBIDDEN:'ليست لديك صلاحية تنفيذ هذه العملية.',INVALID_STORE:'تحقق من اسم المتجر والرابط المقترح.',STORE_SLUG_EXISTS:'تعذر استخدام معرف المتجر؛ حاول مجددًا.',INVALID_PRODUCT:'تحقق من بيانات المنتج.',PRODUCT_SKU_EXISTS:'رمز SKU مستخدم بالفعل في هذا المتجر.',NOT_FOUND:'المورد غير موجود أو لا تملك صلاحية الوصول إليه.'};
   return map[error.message]||'تعذر إتمام العملية. حاول مرة أخرى.';
 }
 async function loadStores(){
   message(stores,'جارٍ تحميل المتاجر…');
   try{
     const data=await api('/api/platform/stores');
     stores.replaceChildren();
     if(!data.stores?.length){message(stores,'لا توجد متاجر بعد. أنشئ أول متجر من النموذج أدناه.');return}
     for(const store of data.stores){
       const card=node('article',undefined,'tile'),row=node('div',undefined,'row'),title=node('strong',store.name),status=node('span',store.status==='draft'?'مسودة':store.status);
       row.append(title,status);card.append(row,node('p','المعرف: '+store.slug,'meta'),node('p','تاريخ الإنشاء: '+new Date(store.created_at).toLocaleString('ar'),'meta'));
       const open=node('button','إدارة المتجر');open.type='button';open.addEventListener('click',()=>openStore(store));card.append(open);stores.append(card);
     }
   }catch(e){message(stores,errorText(e),'error')}
 }
 async function openStore(store){
   selected=store;detail.hidden=false;$('detail-title').textContent=store.name;
   $('products').textContent='جارٍ تحميل المنتجات…';$('orders').textContent='جارٍ تحميل الطلبات…';
   detail.scrollIntoView({behavior:'smooth',block:'start'});
   try{
     const [products,orders]=await Promise.all([api('/api/platform/stores/'+encodeURIComponent(store.id)+'/products'),api('/api/platform/stores/'+encodeURIComponent(store.id)+'/orders')]);
     const productBox=$('products');productBox.replaceChildren();
     if(!products.products?.length)productBox.append(node('p','لا توجد منتجات في هذا المتجر بعد.','meta'));
     for(const p of products.products){const item=node('article',undefined,'tile');item.append(node('strong',p.name),node('p','SKU: '+p.sku+' · '+(Number(p.price_cents)/100).toFixed(2)+' '+p.currency,'meta'),node('p','المخزون: '+p.stock,'meta'));productBox.append(item)}
     const orderBox=$('orders');orderBox.replaceChildren();
     if(!orders.orders?.length)orderBox.append(node('p','لا توجد طلبات مسجلة.','meta'));
     for(const order of orders.orders){const item=node('article',undefined,'tile');item.append(node('strong','طلب '+order.id),node('p','الحالة: '+order.status,'meta'),node('p','الإجمالي: '+(Number(order.total_cents)/100).toFixed(2)+' '+order.currency,'meta'),node('p','الدفع: غير مفعّل','meta'));orderBox.append(item)}
   }catch(e){message($('products'),errorText(e),'error');message($('orders'),errorText(e),'error')}
 }
 $('create-store').addEventListener('submit',async event=>{
   event.preventDefault();if(busy)return;busy=true;$('create-submit').disabled=true;
   try{
     const name=$('store-name').value.trim();const slug='store-'+crypto.randomUUID().slice(0,8);
     const result=await api('/api/platform/stores','POST',{name,slug});
     $('store-name').value='';await loadStores();if(result.store)await openStore(result.store);
   }catch(e){alert(errorText(e))}
   finally{busy=false;$('create-submit').disabled=false}
 });
 $('create-product').addEventListener('submit',async event=>{
   event.preventDefault();if(!selected||busy)return;busy=true;
   const button=event.submitter;if(button)button.disabled=true;
   try{
     const payload={name:$('product-name').value.trim(),sku:$('product-sku').value.trim(),price_cents:Number($('product-price').value),stock:Number($('product-stock').value)};
     await api('/api/platform/stores/'+encodeURIComponent(selected.id)+'/products','POST',payload);
     $('create-product').reset();await openStore(selected);
   }catch(e){alert(errorText(e))}
   finally{busy=false;if(button)button.disabled=false}
 });
 $('reload').addEventListener('click',loadStores);
 $('back').addEventListener('click',()=>{detail.hidden=true;selected=null});
 $('logout').addEventListener('click',async()=>{await fetch('/api/auth/logout',{method:'POST',credentials:'same-origin'});location.href='/login?portal=workspace'});
 loadStores();
})();
</script>`;
  return { body, script };
}
