import { previewProductCsvWith } from '../../tools/product-csv-core.mjs';
const steps=[
  {name:'تفاصيل المتجر',desc:'اسم المتجر ونوعه وبلده ولغته وعملته.',note:'ستُربط هذه الخطوة بإعدادات المتجر الفعلية لاحقًا.'},
  {name:'التصميم والقالب',desc:'اختر قالبًا أو ارفعه أو جهّز تصميمًا بمساعدة الذكاء الاصطناعي.',note:'القوالب والإنشاء بالذكاء الاصطناعي غير موصولة في هذه النسخة.'},
  {name:'المنتجات',desc:'أضف منتجاتك أو استعرض ملف CSV قبل ربط الاستيراد.',note:''},
  {name:'الشحن والتكاملات',desc:'اختر خدمات الشحن والتكاملات المناسبة لنشاطك.',note:'شركات الشحن ومصادر المنتجات غير متصلة في هذه النسخة.'},
  {name:'المدفوعات والاشتراك',desc:'راجع الباقة وخيارات الدفع قبل تفعيل الاشتراك.',note:'لا توجد بوابة دفع أو أسعار مفعّلة في هذه النسخة، ولا يمكن إجراء دفع.'},
  {name:'مراجعة المتجر',desc:'راجع الإعدادات قبل إكمال ربط لوحة التحكم ونشر المتجر.',note:'المراجعة والنشر غير متاحين قبل اكتمال الربط والاختبارات.'}
];
// Catalog names are grounded in workspace-stores-ui-packed.mjs, not a claim of production readiness.
const sections=[
 {name:'جميع المتاجر',desc:'عرض مشاريع المتاجر في مساحة العمل والبحث فيها.',note:'عرض المتاجر يحتاج تسجيل دخول وربط مساحة العمل.'},
 {name:'إنشاء متجر',desc:'إنشاء مشروع متجر كمسودة خاصة وإعداد هويته.',note:'إنشاء المسودة موجود في الكود؛ لا يعني نشر المتجر أو تفعيل الدفع.'},
 {name:'القوالب الجاهزة',desc:'استعراض القوالب الجاهزة لمشروع المتجر.',note:'القسم موجود في الكود ويحتاج الربط والتحقق.'},
 {name:'مسودات المتاجر',desc:'مراجعة مسودات المتاجر في مساحة العمل.',note:'يتطلب الوصول إلى بيانات مساحة العمل الفعلية.'},
 {name:'المتاجر المؤرشفة',desc:'عرض مشاريع المتاجر المؤرشفة.',note:'تغيير الأرشفة على البيانات الحقيقية غير متاح هنا.'},
 {name:'ربط متجر موجود',desc:'ربط مشروع متجر بمتجر تجارة موجود بعد التحقق من الملكية.',note:'يتطلب تحققًا مستقلاً من الملكية والجلسات قبل الربط.'},
 {name:'إدارة المتاجر الأصلية',desc:'الوصول إلى إدارة متاجر التجارة الأصلية.',note:'هذا القسم منفصل عن مسودات مساحة العمل ويحتاج التحقق والربط.'},
 {name:'تجهيز المتجر للمراجعة',desc:'خطوات تجهيز المتجر للمراجعة.',note:'يحتاج الربط والتحقق قبل استخدامه.'},
 {name:'تقرير المتجر',desc:'تقرير المتجر والاستفسارات غير المدفوعة.',note:'وجود التقرير في الكود لا يعني معالجة المدفوعات.'},
 {name:'المنتجات',desc:'إدارة المنتجات الموجودة في كود المنصة.',note:'تتوفر هنا معاينة محلية فقط لملف CSV؛ لا يتم استيراد المنتجات.'},
 {name:'المخزون',desc:'إدارة بيانات المخزون ضمن أقسام المتجر.',note:'يلزم الربط بمتجر حقيقي والتحقق من صلاحيات الوصول.'},
 {name:'مسودات الطلبات',desc:'مراجعة مسودات الطلبات غير المدفوعة.',note:'هذه ليست طلبات مدفوعة، والدفع غير مفعّل في النموذج.'},
 {name:'استفسارات الشراء',desc:'متابعة استفسارات الشراء ضمن المتجر.',note:'يحتاج القسم إلى ربط واختبار على متجر حقيقي.'},
 {name:'العملاء',desc:'عرض إدارة العملاء في أقسام المتجر.',note:'يلزم ربطه بمتجر حقيقي مع التحقق من عزل البيانات والصلاحيات.'},
 {name:'القالب والصفحات',desc:'إعداد مظهر المتجر وصفحاته.',note:'يتطلب ربط محرر التصميم واختبار وظائفه.'},
 {name:'إعدادات المتجر',desc:'إعدادات المتجر ضمن مسارات المنصة.',note:'ليس كل إعداد أو تكامل جاهزًا للتفعيل؛ يتطلب الربط والاختبار.'},
 {name:'فحص جاهزية المتجر',desc:'استعراض فحص جاهزية المتجر الموجود في الكود.',note:'لا تعني هذه القائمة أن المتجر جاهز للنشر.'}
];
const nav=document.querySelector('#steps'), content=document.querySelector('#content'), grid=document.querySelector('#guide-grid');
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e};
const buttons=[];
sections.forEach((section,i)=>{const card=el('button',undefined,'guide-card');card.type='button';card.setAttribute('aria-pressed','false');card.append(el('strong',section.name),el('small','في الكود · غير مرتبط'));card.addEventListener('click',()=>selectSection(i));buttons.push(card);grid.append(card)});
function selectSection(i){
 buttons.forEach((b,n)=>b.setAttribute('aria-pressed',String(n===i)));
 if(sections[i].name==='المنتجات'){selectStep(2,true);document.querySelector('.panel').scrollIntoView({block:'start'});return}
 nav.querySelectorAll('button').forEach(b=>b.removeAttribute('aria-current'));
 document.querySelector('#step-label').textContent='قسم من أقسام المتاجر';
 document.querySelector('#section-title').textContent=sections[i].name;
 document.querySelector('#section-description').textContent=sections[i].desc;
 content.replaceChildren();const box=el('div',undefined,'empty');box.append(el('strong','موجود في المستودع · غير مرتبط هنا'),el('p',sections[i].note));content.append(box);
 document.querySelector('.panel').scrollIntoView({block:'start'});
}
function selectStep(i,keepSection=false){
 if(!keepSection)buttons.forEach(b=>b.setAttribute('aria-pressed','false'));
 nav.replaceChildren();steps.forEach((step,n)=>{const b=el('button',undefined,'step');b.type='button';if(n===i)b.setAttribute('aria-current','step');b.append(el('span',String(n+1),'step-num'),el('span',step.name));b.addEventListener('click',()=>selectStep(n));nav.append(b)});
 document.querySelector('#step-label').textContent=`الخطوة ${i+1} من ${steps.length}`;
 document.querySelector('#section-title').textContent=steps[i].name;
 document.querySelector('#section-description').textContent=steps[i].desc;
 content.replaceChildren();
 if(i!==2){const box=el('div',undefined,'empty');box.append(el('strong','قيد التجهيز'),el('p',steps[i].note));content.append(box);return}
 const area=el('div',undefined,'file-area'), title=el('h3','معاينة ملف المنتجات'), desc=el('p','اختر ملف CSV بفواصل، بحد أقصى ١ ميغابايت و١٠٠٠ صف. لا يتم رفع الملف أو حفظه.');
 const label=el('label','اختيار ملف CSV','file-select');label.htmlFor='csv-file';const input=el('input');input.type='file';input.id='csv-file';input.accept='.csv,text/csv';const status=el('div','','result');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 area.append(title,desc,label,input,status);content.append(area);
 let selection=0;input.addEventListener('change',async()=>{const current=++selection;status.replaceChildren();status.classList.remove('error');area.querySelector('.table-wrap')?.remove();const file=input.files?.[0];if(!file)return;
 try{if(file.size>1_000_000)throw Error('size');const text=await file.text();if(current!==selection)return;const data=previewProductCsvWith(window.Papa,text);status.textContent=`تمت قراءة ${data.rows.length} صف. هذه معاينة فقط؛ لم تُضف المنتجات إلى المتجر.`;
 const wrap=el('div',undefined,'table-wrap'),table=el('table'),head=el('thead'),hr=el('tr'),body=el('tbody');for(const h of data.headers)hr.append(el('th',h));head.append(hr);for(const row of data.rows.slice(0,20)){const tr=el('tr');for(const cell of row)tr.append(el('td',cell));body.append(tr)}table.append(head,body);wrap.append(table);area.append(wrap);
 }catch{if(current!==selection)return;status.classList.add('error');status.textContent='تعذرت قراءة الملف. تأكد أنه CSV صحيح بفواصل، بعناوين فريدة، وضمن الحدود المسموحة.'}
 });
}
selectStep(0);
