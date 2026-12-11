import React, { useState } from 'react';
import { demoShippingQuote } from '../utils/demo-shipping.mjs';

type Quote = { amountMinor:number; currency:string; free:boolean };
const input='mt-2 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900';
const moneyPattern='[0-9]{1,7}([.][0-9]{1,2})?';

export function PreviewShippingCalculator({storeId,currency,ar}:{storeId:string;currency:string;ar:boolean}) {
  const [quote,setQuote]=useState<Quote[]|null>(null);
  const [error,setError]=useState(false);
  const calculate=(event:React.FormEvent<HTMLFormElement>)=>{
    event.preventDefault();const form=new FormData(event.currentTarget);
    try {
      const result=demoShippingQuote({storeId,currency,zoneCountry:String(form.get('zoneCountry')||''),destination:String(form.get('destination')||''),rate:String(form.get('rate')||''),freeAbove:String(form.get('freeAbove')||''),subtotal:String(form.get('subtotal')||'')});
      setQuote(result);setError(false);
    } catch {setQuote(null);setError(true);}
  };
  return <div className="space-y-5">
    <p className="leading-7">{ar?'حاسبة وهمية لاختبار قاعدة شحن ثابتة. لا تتصل بشركة شحن، ولا تحفظ إعدادات، ولا تنشئ شحنة أو سعراً لطلب حقيقي.':'A sample flat-rate calculator. It does not connect to a carrier, save settings, create a shipment, or price a real order.'}</p>
    <form onSubmit={calculate} onChange={()=>{setQuote(null);setError(false);}} className="grid max-w-2xl gap-4 sm:grid-cols-2">
      <label className="font-bold">{ar?'رمز بلد المنطقة، مثال YE':'Zone country code, e.g. YE'}<input className={input} name="zoneCountry" pattern="[A-Za-z]{2}" maxLength={2} defaultValue="YE" required /></label>
      <label className="font-bold">{ar?'رمز بلد الوجهة':'Destination country code'}<input className={input} name="destination" pattern="[A-Za-z]{2}" maxLength={2} defaultValue="YE" required /></label>
      <label className="font-bold">{ar?'رسوم الشحن التجريبية':'Sample shipping rate'} ({currency})<input className={input} name="rate" inputMode="decimal" pattern={moneyPattern} defaultValue="10" required /></label>
      <label className="font-bold">{ar?'قيمة المنتجات التجريبية':'Sample order subtotal'} ({currency})<input className={input} name="subtotal" inputMode="decimal" pattern={moneyPattern} defaultValue="50" required /></label>
      <label className="font-bold">{ar?'شحن مجاني من مبلغ، اختياري':'Free shipping threshold, optional'} ({currency})<input className={input} name="freeAbove" inputMode="decimal" pattern={moneyPattern} /></label>
      <div className="flex items-end"><button className="min-h-11 rounded-lg bg-[#004457] px-5 py-2 font-bold text-white">{ar?'احسب تجريبياً':'Calculate sample'}</button></div>
    </form>
    {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-900">{ar?'تحقق من رموز البلدان والمبالغ المدخلة.':'Check the country codes and amounts.'}</p>}
    {quote && <div role="status" className="rounded-lg border border-slate-200 p-4">{quote.length===0?(ar?'لا يتوفر خيار تجريبي لهذه الوجهة.':'No sample option for this destination.'):<><strong>{ar?'رسوم الشحن التجريبية':'Sample shipping'}: {(quote[0].amountMinor/100).toFixed(2)} {quote[0].currency}</strong>{quote[0].free && <p className="mt-1 text-sm">{ar?'انطبق حد الشحن المجاني التجريبي.':'The sample free-shipping threshold applies.'}</p>}</>}</div>}
  </div>;
}
