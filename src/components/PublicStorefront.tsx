import React,{useEffect,useState} from 'react';

type Lang='ar'|'en';
type StoreData={store:{name:string;slug:string;description:string;contactEmail:string;currency:string;locale:'ar'|'en';shippingNote:string;returnPolicy:string};products:Array<{id:string;name:string;sku:string;priceCents:number;stock:number}>};
export function PublicStorefront({lang,slug}:{lang:Lang;slug:string}){
 const [data,setData]=useState<StoreData|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState('');
 const ar=lang==='ar';
 useEffect(()=>{let active=true;setLoading(true);setError('');fetch('/api/public/stores/'+encodeURIComponent(slug),{credentials:'omit',cache:'no-store'}).then(async r=>{const body=await r.json();if(!r.ok)throw new Error(body.error||'STORE_NOT_AVAILABLE');return body as StoreData}).then(value=>{if(active)setData(value)}).catch(()=>{if(active)setError(ar?'هذا المتجر غير متاح للمعاينة أو لم تتم الموافقة عليه بعد.':'This store is unavailable or has not been approved for preview yet.')}).finally(()=>{if(active)setLoading(false)});return()=>{active=false}},[slug,ar]);
 const box:React.CSSProperties={background:'#fff',border:'1px solid #e6eaf0',borderRadius:18,padding:20};
 const money=(cents:number,currency:string)=>new Intl.NumberFormat(ar?'ar':'en-US',{style:'currency',currency}).format(cents/100);
 return <main dir={ar?'rtl':'ltr'} style={{minHeight:'70vh',background:'#f6f8fb',padding:'clamp(24px,6vw,64px) 16px',color:'#142033'}}>
  <div style={{maxWidth:1100,margin:'0 auto'}}>
   <a href="#/" style={{color:'#8b6a2e',textDecoration:'none'}}>QABS · {ar?'العودة إلى قبس':'Back to QABS'}</a>
   {loading?<p style={{padding:30,textAlign:'center'}}>{ar?'جارٍ تحميل المتجر...':'Loading storefront...'}</p>:error?<section style={{...box,maxWidth:620,margin:'40px auto',textAlign:'center'}}><h1>{ar?'المتجر غير متاح':'Store unavailable'}</h1><p>{error}</p></section>:data&&<>
    <header style={{...box,marginTop:22,borderTop:'4px solid #c99b3b'}}><div style={{fontSize:12,letterSpacing:2,color:'#9a7839',fontWeight:800}}>QABS STOREFRONT PREVIEW</div><h1 style={{fontSize:'clamp(30px,5vw,48px)',color:'#081b36',margin:'10px 0'}}>{data.store.name}</h1>{data.store.description&&<p style={{color:'#637083',lineHeight:1.9,maxWidth:760}}>{data.store.description}</p>}<span style={{display:'inline-block',background:'#fff4d6',color:'#76540d',padding:'7px 12px',borderRadius:30,fontSize:12,fontWeight:700}}>{ar?'معاينة متجر معتمد — الدفع غير متاح':'Approved store preview — checkout disabled'}</span></header>
    <section style={{marginTop:26}}><div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:12,flexWrap:'wrap'}}><h2 style={{color:'#081b36'}}>{ar?'المنتجات':'Products'}</h2><span style={{color:'#637083',fontSize:13}}>{data.products.length} {ar?'منتج':'products'}</span></div>
     {data.products.length?<div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(min(100%,230px),1fr))',gap:14}}>{data.products.map(p=><article key={p.id} style={box}><div style={{height:120,display:'grid',placeItems:'center',background:'#f1f4f7',borderRadius:12,color:'#b18a3c',fontSize:38}}>◇</div><h3 style={{color:'#102a4b'}}>{p.name}</h3><p style={{fontWeight:800,fontSize:19}}>{money(p.priceCents,data.store.currency)}</p><small style={{color:'#637083'}}>{p.stock>0?(ar?'متوفر':'In stock'):(ar?'غير متوفر':'Out of stock')} · SKU {p.sku}</small></article>)}</div>:<div style={box}>{ar?'لم تتم إضافة منتجات لهذا المتجر بعد.':'No products have been added to this store yet.'}</div>}
    </section>
    {(data.store.shippingNote||data.store.returnPolicy||data.store.contactEmail)&&<section style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(220px,1fr))',gap:14,marginTop:24}}>{data.store.shippingNote&&<div style={box}><h3>{ar?'معلومات الشحن':'Shipping information'}</h3><p style={{whiteSpace:'pre-wrap',lineHeight:1.8}}>{data.store.shippingNote}</p></div>}{data.store.returnPolicy&&<div style={box}><h3>{ar?'سياسة الإرجاع':'Return policy'}</h3><p style={{whiteSpace:'pre-wrap',lineHeight:1.8}}>{data.store.returnPolicy}</p></div>}{data.store.contactEmail&&<div style={box}><h3>{ar?'التواصل':'Contact'}</h3><a href={'mailto:'+data.store.contactEmail}>{data.store.contactEmail}</a></div>}</section>}
    <p style={{textAlign:'center',fontSize:12,color:'#8a95a2',marginTop:28}}>{ar?'نسخة معاينة فقط. لا توجد سلة أو دفع أو تنفيذ طلبات حقيقي.':'Preview only. Cart, checkout and real order fulfillment are not available.'}</p>
   </>}
  </div>
 </main>
}
