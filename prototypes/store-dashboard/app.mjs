import { previewProductCsvWith } from '../../tools/product-csv-core.mjs';
const steps=[
  {name:'تفاصيل المتجر',desc:'اسم المتجر ونوعه وبلده ولغته وعملته.',note:'ستُربط هذه الخطوة بإعدادات المتجر الفعلية لاحقًا.'},
  {name:'التصميم والقالب',desc:'اختر قالبًا أو ارفعه أو جهّز تصميمًا بمساعدة الذكاء الاصطناعي.',note:'القوالب والإنشاء بالذكاء الاصطناعي غير موصولة في هذه النسخة.'},
  {name:'المنتجات',desc:'أضف منتجاتك أو استعرض ملف CSV قبل ربط الاستيراد.',note:''},
  {name:'الشحن والتكاملات',desc:'اختر خدمات الشحن والتكاملات المناسبة لنشاطك.',note:'شركات الشحن ومصادر المنتجات غير متصلة في هذه النسخة.'},
  {name:'المدفوعات والاشتراك',desc:'راجع الباقة وخيارات الدفع قبل تفعيل الاشتراك.',note:'لا توجد بوابة دفع أو أسعار مفعّلة في هذه النسخة، ولا يمكن إجراء دفع.'},
  {name:'مراجعة المتجر',desc:'راجع الإعدادات قبل إكمال ربط لوحة التحكم ونشر المتجر.',note:'المراجعة والنشر غير متاحين قبل اكتمال الربط والاختبارات.'}
];
const tools=['المنتجات والمخزون','الطلبات والعملاء','التصميم والصفحات','التقارير والخصومات','الدفع والمحفظة','الشحن والتوصيل','النطاق والتكاملات','الإعدادات والصلاحيات'];
const nav=document.querySelector('#steps'), content=document.querySelector('#content'), grid=document.querySelector('#guide-grid');
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e};
for(const name of tools){const card=el('div',undefined,'guide-card');card.append(el('strong',name),el('small','غير موصول'));grid.append(card)}
function selectStep(i){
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
