import React from 'react';
import { useApp } from '../context/AppContext.tsx';
import {
  ArrowUpLeft, ArrowLeft, Building2, FileCheck2, Store, CreditCard, Bitcoin, WalletCards,
  Palette, Code2, Megaphone, BriefcaseBusiness, Sparkles, Globe2,
  ShieldCheck, Layers3
} from 'lucide-react';

interface QabsLandingProps {
  onOpenFormationModal: (stateCode?: string) => void;
  onOpenStoreModal: () => void;
  onOpenAIModal?: () => void;
}

const moneyServices = [
  { no: '01', title: 'تأسيس الشركات', icon: Building2, action: 'formation', image: 'https://images.unsplash.com/photo-1450101499163-c8848c66ca85?auto=format&fit=crop&w=900&q=85' },
  { no: '02', title: 'البطاقات والحسابات البنكية', icon: WalletCards, action: 'portal', image: 'https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?auto=format&fit=crop&w=900&q=85' },
  { no: '03', title: 'العملات الرقمية', icon: Bitcoin, action: 'portal', image: 'https://images.unsplash.com/photo-1621761191319-c6fb62004040?auto=format&fit=crop&w=900&q=85' },
  { no: '04', title: 'بوابات الدفع', icon: CreditCard, action: 'portal', image: 'https://images.unsplash.com/photo-1556740738-b6a63e27c4df?auto=format&fit=crop&w=900&q=85' }
];

const otherServices = [
  { no: '01', title: 'الامتثال والتجديدات', icon: FileCheck2, action: 'portal', image: 'https://images.unsplash.com/photo-1450101499163-c8848c66ca85?auto=format&fit=crop&w=900&q=85' },
  { no: '02', title: 'المتاجر الإلكترونية', icon: Store, action: 'store', image: 'https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?auto=format&fit=crop&w=900&q=85' },
  { no: '03', title: 'الهوية التجارية', icon: Palette, action: 'portal', image: 'https://images.unsplash.com/photo-1558655146-d09347e92766?auto=format&fit=crop&w=900&q=85' },
  { no: '04', title: 'التصميم والتطوير', icon: Code2, action: 'studio', image: 'https://images.unsplash.com/photo-1461749280684-dccba630e2f6?auto=format&fit=crop&w=900&q=85' },
  { no: '05', title: 'التسويق الرقمي', icon: Megaphone, action: 'portal', image: 'https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=900&q=85' },
  { no: '06', title: 'الاستشارات', icon: BriefcaseBusiness, action: 'portal', image: 'https://images.unsplash.com/photo-1556761175-b413da4baf72?auto=format&fit=crop&w=900&q=85' },
  { no: '07', title: 'الحلول الرقمية', icon: Layers3, action: 'portal', image: 'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=900&q=85' }
];

export const QabsLanding: React.FC<QabsLandingProps> = ({
  onOpenFormationModal,
  onOpenStoreModal,
  onOpenAIModal
}) => {
  const { setMode } = useApp();
  const go = (action: string) => {
    if (action === 'formation') onOpenFormationModal('WY');
    else if (action === 'store') onOpenStoreModal();
    else if (action === 'studio') setMode('store_builder');
    else setMode('portal');
  };

  return (
    <div dir="rtl" className="qabs-home bg-[#F7FAF9] text-[#073D43]">
      <section className="relative isolate overflow-hidden bg-[#073D43] text-white">
        <div aria-hidden="true" className="absolute -left-28 -top-32 h-[30rem] w-[30rem] rounded-full border border-[#21B7A8]/20" />
        <div aria-hidden="true" className="absolute -left-12 -top-16 h-[22rem] w-[22rem] rounded-full border border-[#21B7A8]/20" />
        <div aria-hidden="true" className="absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-[#0B7775]/20 to-transparent" />
        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-5 py-20 sm:px-8 lg:grid-cols-[1.1fr_.9fr] lg:py-28">
          <div className="max-w-2xl">
            <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-[#35C4B3]/30 bg-white/5 px-4 py-2 text-xs font-bold text-[#8DE1D5]">
              <Sparkles className="h-4 w-4" /> قبس — أعمالك تبدأ من هنا
            </div>
            <h1 className="text-4xl font-black leading-[1.25] tracking-tight sm:text-6xl">
              كل ما تحتاجه
              <span className="block text-[#42C9B6]">لبناء أعمالك الرقمية</span>
              في مكان واحد.
            </h1>
            <p className="mt-6 max-w-xl text-base leading-8 text-white/75 sm:text-lg">
              من تأسيس شركتك إلى إطلاق متجرك وتطوير حضورك الرقمي — ابدأ بخطوة واحدة.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <button onClick={() => onOpenFormationModal('WY')} className="inline-flex min-h-14 items-center gap-3 rounded-xl bg-[#20B6A5] px-7 text-sm font-extrabold text-[#042F35] shadow-lg shadow-black/15 transition hover:-translate-y-0.5 hover:bg-[#48D1C0] focus:outline-none focus-visible:ring-2 focus-visible:ring-white">
                ابدأ مشروعك <ArrowLeft className="h-4 w-4" />
              </button>
              <button onClick={onOpenStoreModal} className="inline-flex min-h-14 items-center gap-3 rounded-xl border border-white/25 bg-white/5 px-7 text-sm font-bold text-white transition hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-white">
                أنشئ متجرك <Store className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-12 flex flex-wrap items-center gap-x-7 gap-y-3 text-xs font-semibold text-white/65">
              <span className="inline-flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-[#42C9B6]" /> خطوات واضحة</span>
              <span className="inline-flex items-center gap-2"><Globe2 className="h-4 w-4 text-[#42C9B6]" /> خدمات رقمية</span>
              <span className="inline-flex items-center gap-2"><Layers3 className="h-4 w-4 text-[#42C9B6]" /> إدارة موحدة</span>
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-lg">
            <div className="absolute -inset-5 rounded-[2rem] bg-[#20B6A5]/10 blur-2xl" />
            <div className="relative overflow-hidden rounded-[2rem] border border-white/15 bg-white/[0.07] p-5 shadow-2xl backdrop-blur">
              <div className="flex items-center justify-between border-b border-white/10 pb-5">
                <div className="flex items-center gap-3">
                  <div className="grid h-11 w-11 place-items-center rounded-xl bg-[#20B6A5] text-[#073D43]"><Store className="h-5 w-5" /></div>
                  <div><div className="font-extrabold">مساحة أعمالك</div><div className="mt-1 text-xs text-white/55">قبس</div></div>
                </div>
                <span className="rounded-full bg-[#20B6A5]/15 px-3 py-1 text-[11px] font-bold text-[#72DCCF]">QABS</span>
              </div>
              <div className="grid grid-cols-2 gap-3 py-5">
                {[
                  ['الشركات', Building2], ['المتاجر', Store],
                  ['الطلبات', FileCheck2], ['التطوير', Code2]
                ].map(([label, Icon]: any, i) => (
                  <div key={i} className="rounded-2xl border border-white/10 bg-[#062F35]/70 p-4">
                    <Icon className="mb-7 h-5 w-5 text-[#42C9B6]" />
                    <div className="text-sm font-bold">{label}</div>
                  </div>
                ))}
              </div>
              <div className="flex items-center justify-between rounded-xl bg-[#20B6A5] px-4 py-4 text-[#073D43]">
                <div><div className="text-xs font-bold opacity-70">ابدأ من هنا</div><div className="mt-1 font-black">أنشئ طلبك الأول</div></div>
                <ArrowUpLeft className="h-5 w-5" />
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-16 sm:px-8 lg:py-20">
        <div className="mb-8 max-w-3xl">
          <div className="mb-3 text-xs font-black tracking-[.18em] text-[#11998D]">المال والأعمال</div>
          <h2 className="text-3xl font-black tracking-tight sm:text-4xl">حلولك المالية والتجارية في مكان واحد</h2>
          <p className="mt-4 text-base leading-8 text-[#52716D] sm:text-lg">
            نساعدك على تأسيس أعمالك، والوصول إلى حلول الحسابات والبطاقات وبوابات الدفع والعملات الرقمية، وفق متطلبات كل جهة وشروط الأهلية.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {moneyServices.map((service) => {
            const Icon = service.icon;
            return (
              <button key={service.no} onClick={() => go(service.action)} className="group flex min-h-52 flex-col items-start rounded-2xl border border-[#DCE9E6] bg-white p-6 text-right shadow-[0_4px_18px_rgba(7,61,67,.035)] transition hover:-translate-y-1 hover:border-[#20B6A5]/60 hover:shadow-[0_14px_34px_rgba(7,61,67,.09)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#20B6A5]">
                <span className="relative mb-5 block h-36 w-full overflow-hidden rounded-xl bg-[#E9F7F4]">
                  <img src={service.image} alt={service.title} loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
                  <span className="absolute inset-0 bg-gradient-to-t from-[#052F34]/65 via-transparent to-transparent" />
                  <span className="absolute bottom-3 right-3 grid h-10 w-10 place-items-center rounded-xl bg-white/90 text-[#087C75]"><Icon className="h-5 w-5" /></span>
                </span>
                <span className="text-lg font-extrabold text-[#073D43]">{service.title}</span>
                <span className="mt-3 inline-flex items-center gap-2 text-xs font-bold text-[#15998D]">استكشف الخدمة <ArrowLeft className="h-4 w-4 transition group-hover:-translate-x-1" /></span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="bg-[#073D43] py-16 text-white sm:py-20">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <div className="mb-9 flex items-end justify-between gap-4">
            <div>
              <div className="mb-3 text-xs font-black tracking-[.18em] text-[#42C9B6]">اختيارات قبس</div>
              <h2 className="text-3xl font-black sm:text-4xl">العروض</h2>
            </div>
            <button onClick={() => setMode('portal')} className="inline-flex items-center gap-2 rounded-xl border border-white/20 px-4 py-3 text-xs font-bold text-white transition hover:border-[#42C9B6] hover:text-[#42C9B6]">كل العروض <ArrowLeft className="h-4 w-4" /></button>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            {[
              { title: 'تأسيس الأعمال', desc: 'حلول بدء النشاط وتجهيز متطلبات التأسيس', icon: Building2 },
              { title: 'إطلاق المتاجر', desc: 'حلول إنشاء المتجر وتجهيزه للانطلاق', icon: Store },
              { title: 'حلول الدفع والحسابات', desc: 'خيارات مساعدة مالية وتجارية بحسب الأهلية', icon: WalletCards }
            ].map((offer) => {
              const Icon = offer.icon;
              return (
                <button key={offer.title} onClick={() => setMode('portal')} className="group rounded-2xl border border-white/15 bg-white/[.06] p-6 text-right transition hover:-translate-y-1 hover:border-[#42C9B6]/60 hover:bg-white/[.1]">
                  <Icon className="mb-8 h-7 w-7 text-[#42C9B6]" />
                  <h3 className="text-xl font-extrabold">{offer.title}</h3>
                  <p className="mt-2 text-sm leading-7 text-white/65">{offer.desc}</p>
                  <span className="mt-6 inline-flex items-center gap-2 text-xs font-bold text-[#42C9B6]">اكتشف العرض <ArrowLeft className="h-4 w-4 transition group-hover:-translate-x-1" /></span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-16 sm:px-8 lg:py-20">
        <div className="mb-9">
          <div className="mb-3 text-xs font-black tracking-[.18em] text-[#11998D]">خدمات إضافية</div>
          <h2 className="text-3xl font-black tracking-tight sm:text-4xl">مساحة أوسع لنمو أعمالك</h2>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {otherServices.map((service) => {
            const Icon = service.icon;
            return (
              <button key={service.no} onClick={() => go(service.action)} className="group flex min-h-28 items-center gap-5 rounded-2xl border border-[#DCE9E6] bg-white p-5 text-right shadow-[0_4px_18px_rgba(7,61,67,.035)] transition duration-200 hover:-translate-y-1 hover:border-[#20B6A5]/60 hover:shadow-[0_14px_34px_rgba(7,61,67,.09)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#20B6A5]">
                <span className="relative h-20 w-24 shrink-0 overflow-hidden rounded-xl bg-[#E9F7F4]">
                  <img src={service.image} alt={service.title} loading="lazy" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
                  <span className="absolute inset-0 bg-[#073D43]/10" />
                  <span className="absolute bottom-1 right-1 grid h-7 w-7 place-items-center rounded-lg bg-white/90 text-[#087C75]"><Icon className="h-4 w-4" /></span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-base font-extrabold text-[#073D43]">{service.title}</span>
                </span>
                <ArrowLeft className="h-4 w-4 shrink-0 text-[#8AA9A5] transition group-hover:-translate-x-1 group-hover:text-[#087C75]" />
              </button>
            );
          })}
        </div>
      </section>

      <section className="bg-[#EAF4F1]">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-7 px-5 py-14 sm:px-8 md:flex-row md:items-center">
          <div><h2 className="text-2xl font-black sm:text-3xl">جاهز تبدأ؟</h2><p className="mt-2 text-sm text-[#426663]">اختر خطوتك الأولى ودع الباقي يبدأ من هنا.</p></div>
          <div className="flex flex-wrap gap-3">
            <button onClick={() => onOpenFormationModal('WY')} className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-[#073D43] px-6 text-sm font-extrabold text-white transition hover:bg-[#0B7775]">تأسيس شركة <ArrowLeft className="h-4 w-4" /></button>
            <button onClick={() => onOpenAIModal?.()} className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-[#0B7775]/25 bg-white px-6 text-sm font-extrabold text-[#073D43] transition hover:border-[#20B6A5]">تحدث مع قبس <Sparkles className="h-4 w-4" /></button>
          </div>
        </div>
      </section>
    </div>
  );
};
