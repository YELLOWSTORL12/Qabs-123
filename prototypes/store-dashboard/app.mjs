import { previewProductCsvWith } from '../../tools/product-csv-core.mjs';
import { mapProductRows } from '../../tools/product-csv-mapping.mjs';
import { getTemplates } from '../../infrastructure/cloudflare/workers/qabs-digital-portal-staging/templates-packed.mjs';
import { COUNTRIES } from '../../infrastructure/cloudflare/workers/qabs-digital-portal-staging/countries.mjs';
const steps=[
  {name:'تفاصيل المتجر',desc:'اسم المتجر ونوعه وبلده ولغته وعملته.',note:'ستُربط هذه الخطوة بإعدادات المتجر الفعلية لاحقًا.'},
  {name:'التصميم والقالب',desc:'اختر قالبًا أو ارفعه أو جهّز تصميمًا بمساعدة الذكاء الاصطناعي.',note:'القوالب والإنشاء بالذكاء الاصطناعي غير موصولة في هذه النسخة.'},
  {name:'المنتجات',desc:'أضف منتجاتك أو استعرض ملف CSV قبل ربط الاستيراد.',note:''},
  {name:'الشحن والتكاملات',desc:'اختر خدمات الشحن والتكاملات المناسبة لنشاطك.',note:'شركات الشحن ومصادر المنتجات غير متصلة في هذه النسخة.'},
  {name:'المدفوعات والاشتراك',desc:'راجع الباقة وخيارات الدفع قبل تفعيل الاشتراك.',note:'لا توجد بوابة دفع أو أسعار مفعّلة في هذه النسخة، ولا يمكن إجراء دفع.'},
  {name:'مراجعة المتجر',desc:'راجع ما أدخلته مؤقتًا قبل اكتمال ربط المتجر.',note:'المراجعة للتجربة فقط؛ لا يتم حفظ المتجر أو نشره.'}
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
const draft={name:'',kind:'',language:'',country:'',currency:'',time_zone:'',template_key:''};
let templateCatalog=[];
const kindNames={physical:'منتجات فعلية',digital:'منتجات رقمية',mixed:'منتجات مختلطة'};
const languageNames={ar:'العربية',en:'الإنجليزية'};
const regionNames=new Intl.DisplayNames(['ar'],{type:'region'});
function field(form,key,title,options){
 const label=el('label',title,'field');const control=el(options?'select':'input');control.name=key;control.id='draft-'+key;control.required=true;
 if(options){const placeholder=el('option','اختر '+title);placeholder.value='';control.append(placeholder);for(const [value,text] of options){const option=el('option',text);option.value=value;control.append(option)}}
 else{control.type='text';control.maxLength=120;control.placeholder='مثال: متجر الأناقة';control.pattern='[^<>\\x00-\\x1F]+';}
 control.value=draft[key];control.addEventListener('input',()=>{draft[key]=control.value;if(key==='name')document.querySelector('.store-badge b').textContent=draft.name.trim()||'متجر جديد'});
 label.append(control);form.append(label);return control;
}
function renderIdentity(){
 const form=el('form',undefined,'setup-form');form.noValidate=false;
 form.append(el('p','تُحفظ المدخلات في هذه الصفحة مؤقتًا فقط، وستختفي عند إعادة تحميلها.','form-note'));
 const fields=el('div',undefined,'form-grid');
 field(fields,'name','اسم المتجر');field(fields,'kind','نوع المتجر',[['physical',kindNames.physical],['digital',kindNames.digital],['mixed',kindNames.mixed]]);
 field(fields,'language','لغة المتجر',[['ar','العربية'],['en','الإنجليزية']]);
 field(fields,'country','بلد المنشأة',COUNTRIES.map(v=>[v,regionNames.of(v)]).sort((a,b)=>a[1].localeCompare(b[1],'ar')));
 field(fields,'currency','العملة',Intl.supportedValuesOf('currency').map(v=>[v,v]));
 field(fields,'time_zone','المنطقة الزمنية',['UTC',...Intl.supportedValuesOf('timeZone')].map(v=>[v,v]));
 form.append(fields);const controls=el('div',undefined,'flow-actions'),next=el('button','متابعة إلى التصميم','primary');next.type='submit';controls.append(next);form.append(controls);
 form.addEventListener('submit',e=>{e.preventDefault();const n=form.querySelector('#draft-name');if(!draft.name.trim()){n.setCustomValidity('أدخل اسم المتجر');n.reportValidity();n.addEventListener('input',()=>n.setCustomValidity(''),{once:true});return}selectStep(1)});content.append(form);
}
async function renderTemplates(){
 const host=el('div',undefined,'templates'),intro=el('p','اختر قالبًا من القائمة الموجودة في المستودع أو تخطَّ هذه الخطوة. الاختيار مؤقت ولا يطبّق قالبًا على متجر حقيقي.','form-note');
 const searchLabel=el('label','ابحث عن قالب','field'),search=el('input');search.type='search';search.placeholder='مثال: أزياء أو إلكترونيات';searchLabel.append(search);
 const status=el('p','جارٍ تحميل القوالب…','form-note');status.setAttribute('role','status');const cards=el('div',undefined,'template-grid');
 const extras=el('div',undefined,'template-extras');for(const [title,note] of [['إنشاء قالب بالذكاء الاصطناعي','قيد التجهيز — الخدمة غير متصلة'],['رفع قالب','قيد التجهيز — الرفع غير متاح بعد']]){const item=el('div',undefined,'template-extra');item.append(el('strong',title),el('small',note));extras.append(item)}
 const skip=el('button','تخطي واختيار لاحقًا','skip-template');skip.type='button';skip.addEventListener('click',()=>{draft.template_key='';selectStep(2)});host.append(intro,searchLabel,status,cards,extras,skip);content.append(host);
 const update=()=>{cards.replaceChildren();const q=search.value.trim().toLocaleLowerCase('ar');const filtered=templateCatalog.filter(t=>t.ar.toLocaleLowerCase('ar').includes(q));status.textContent=filtered.length?`عدد القوالب: ${filtered.length}`:'لا توجد قوالب مطابقة.';
 for(const t of filtered){const label=el('label',undefined,'template-card'),radio=el('input');radio.type='radio';radio.name='template';radio.value=t.key;radio.checked=draft.template_key===t.key;radio.addEventListener('change',()=>{draft.template_key=t.key});const body=el('span',undefined,'template-body');body.append(el('strong',t.ar),el('small','قالب موجود في المستودع'));label.append(radio,body);cards.append(label)}};
 search.addEventListener('input',update);
 try{const result=await getTemplates();templateCatalog=(Array.isArray(result.catalog)?result.catalog:[]).filter(t=>typeof t.key==='string'&&/^qabs-[a-z]+$/.test(t.key)&&typeof t.ar==='string'&&t.ar.length<=100).slice(0,100).map(t=>({key:t.key,ar:t.ar}));if(!host.isConnected)return;update()}catch{if(host.isConnected)status.textContent='تعذّر تحميل قائمة القوالب في النسخة المحلية.'}
}
function renderReview(){
 const box=el('div',undefined,'review');box.append(el('h3','بيانات المتجر المؤقتة'));
 const data=[['اسم المتجر',draft.name.trim()],['نوع المتجر',kindNames[draft.kind]],['اللغة',languageNames[draft.language]],['بلد المنشأة',draft.country?regionNames.of(draft.country):''],['العملة',draft.currency],['المنطقة الزمنية',draft.time_zone],['القالب',templateCatalog.find(t=>t.key===draft.template_key)?.ar||'']];
 const list=el('dl');for(const [name,value] of data){const row=el('div',undefined,'review-row');row.append(el('dt',name),el('dd',value||'لم يُحدد'));list.append(row)}
 box.append(list,el('p','هذه مراجعة مؤقتة فقط؛ لم يُنشأ متجر ولم يتم الدفع أو النشر.','form-note'));content.append(box);
}
function flowActions(i){const group=el('div',undefined,'flow-actions');if(i>0){const prev=el('button','السابق','secondary');prev.type='button';prev.addEventListener('click',()=>selectStep(i-1));group.append(prev)}if(i<5){const next=el('button',i===4?'مراجعة البيانات':'متابعة','primary');next.type='button';next.addEventListener('click',()=>selectStep(i+1));group.append(next)}content.append(group)}
function renderProductMapping(area,data){
 const box=el('section',undefined,'mapping');box.append(el('h3','مطابقة أعمدة المنتجات'),el('p','اختر عمودًا لكل حقل. السعر بوحدة السنت الأمريكي: 1250 تعني 12.50 دولار؛ لا يُجرى تحويل عملة. أدخل السعر والكمية أرقامًا صحيحة غير سالبة دون فواصل أو رموز. الحد الأقصى للتحقق 100 منتج في الدفعة.'));
 const grid=el('div',undefined,'mapping-grid'),selects={};
 for(const [key,title,optional] of [['title','اسم المنتج',false],['description','الوصف (اختياري)',true],['price_cents','السعر بالسنت',false],['stock','الكمية المتوفرة',false]]){
  const label=el('label',title,'field'),select=el('select');select.name='map-'+key;const blank=el('option',optional?'لا يوجد':'اختر عمودًا');blank.value='';select.append(blank);
  data.headers.forEach((header,i)=>{const option=el('option',header);option.value=String(i);select.append(option)});selects[key]=select;label.append(select);grid.append(label);
 }
 const button=el('button','التحقق من البيانات','primary mapping-button');button.type='button';const result=el('div',undefined,'mapping-result');result.setAttribute('role','status');result.setAttribute('aria-live','polite');
 for(const select of Object.values(selects))select.addEventListener('change',()=>result.replaceChildren());
 button.addEventListener('click',()=>{result.replaceChildren();try{
  const mapping=Object.fromEntries(Object.entries(selects).map(([k,s])=>[k,s.value===''?null:Number(s.value)]));const checked=mapProductRows(data,mapping);
  if(checked.errors.length){result.append(el('p',`يوجد ${checked.errors.length} سجل يحتاج تصحيحًا. لم يُضف أي منتج.`,'mapping-error'));const names={title:'اسم المنتج',description:'الوصف',price_cents:'السعر بالسنت',stock:'الكمية'};const list=el('ul');for(const err of checked.errors.slice(0,20))list.append(el('li',`السجل ${err.record}: ${err.fields.map(f=>names[f]).join('، ')}`));result.append(list);if(checked.errors.length>20)result.append(el('p','تُعرض أول 20 نتيجة فقط.'));return}
  result.append(el('p',`اجتاز ${checked.products.length} منتج التحقق المحلي. لم تُضف المنتجات إلى المتجر.`,'mapping-success'));
  const wrap=el('div',undefined,'table-wrap'),table=el('table'),head=el('thead'),hr=el('tr'),body=el('tbody');for(const h of ['اسم المنتج','الوصف','السعر بالسنت','الكمية'])hr.append(el('th',h));head.append(hr);
  for(const product of checked.products.slice(0,20)){const tr=el('tr');for(const value of [product.title,product.description,String(product.price_cents),String(product.stock)])tr.append(el('td',value));body.append(tr)}table.append(head,body);wrap.append(table);result.append(wrap);
 }catch(err){const messages={mapping_required:'اختر الأعمدة المطلوبة لكل حقل.',mapping_duplicate:'اختر عمودًا مختلفًا لكل حقل.',too_many_rows:'التحقق محدود بـ 100 منتج في الدفعة؛ قسّم الملف أولًا.',empty_rows:'لا يحتوي الملف على منتجات.'};result.append(el('p',messages[err.message]||'تعذّر التحقق من البيانات.','mapping-error'))}});
 box.append(grid,button,result);area.append(box);
}
function selectStep(i,keepSection=false){
 if(!keepSection)buttons.forEach(b=>b.setAttribute('aria-pressed','false'));
 nav.replaceChildren();steps.forEach((step,n)=>{const b=el('button',undefined,'step');b.type='button';if(n===i)b.setAttribute('aria-current','step');b.append(el('span',String(n+1),'step-num'),el('span',step.name));b.addEventListener('click',()=>selectStep(n));nav.append(b)});
 document.querySelector('#step-label').textContent=`الخطوة ${i+1} من ${steps.length}`;
 document.querySelector('#section-title').textContent=steps[i].name;
 document.querySelector('#section-description').textContent=steps[i].desc;
 content.replaceChildren();
 if(i===0){renderIdentity();return}
 if(i===1){renderTemplates();flowActions(i);return}
 if(i===5){renderReview();flowActions(i);return}
 if(i!==2){const box=el('div',undefined,'empty');box.append(el('strong','قيد التجهيز'),el('p',steps[i].note));content.append(box);flowActions(i);return}
 const area=el('div',undefined,'file-area'), title=el('h3','معاينة ملف المنتجات'), desc=el('p','اختر ملف CSV بفواصل، بحد أقصى ١ ميغابايت و١٠٠٠ صف. لا يتم رفع الملف أو حفظه.');
 const label=el('label','اختيار ملف CSV','file-select');label.htmlFor='csv-file';const input=el('input');input.type='file';input.id='csv-file';input.accept='.csv,text/csv';const status=el('div','','result');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 area.append(title,desc,label,input,status);content.append(area);flowActions(i);
 let selection=0;input.addEventListener('change',async()=>{const current=++selection;status.replaceChildren();status.classList.remove('error');area.querySelector('.table-wrap')?.remove();area.querySelector('.mapping')?.remove();const file=input.files?.[0];if(!file)return;
 try{if(file.size>1_000_000)throw Error('size');const text=await file.text();if(current!==selection)return;const data=previewProductCsvWith(window.Papa,text);status.textContent=`تمت قراءة ${data.rows.length} صف. هذه معاينة فقط؛ لم تُضف المنتجات إلى المتجر.`;
 const wrap=el('div',undefined,'table-wrap'),table=el('table'),head=el('thead'),hr=el('tr'),body=el('tbody');for(const h of data.headers)hr.append(el('th',h));head.append(hr);for(const row of data.rows.slice(0,20)){const tr=el('tr');for(const cell of row)tr.append(el('td',cell));body.append(tr)}table.append(head,body);wrap.append(table);area.append(wrap);renderProductMapping(area,data);
 }catch{if(current!==selection)return;status.classList.add('error');status.textContent='تعذرت قراءة الملف. تأكد أنه CSV صحيح بفواصل، بعناوين فريدة، وضمن الحدود المسموحة.'}
 });
}
selectStep(0);
