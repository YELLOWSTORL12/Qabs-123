import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext.tsx';
import { createStudioApi } from '../services/studioApi.mjs';
import { buildFormationServiceRequest } from '../services/formationRequestPayload.mjs';
import { X, ShieldCheck, Building2, ArrowRight, ArrowLeft } from 'lucide-react';
import {
  US_STATES_PRICING,
  QABS_FORMATION_PKGS,
  QABS_FORMATION_ADDONS
} from '../data/usStatesPricing.ts';

interface FormationWizardModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialStateCode?: string;
}

export const FormationWizardModal: React.FC<FormationWizardModalProps> = ({
  isOpen,
  onClose,
  initialStateCode = 'WY'
}) => {
  const { language, authStatus, setAuthModalOpen, setAuthMode, showToast } = useApp();
  const [api] = useState(() => createStudioApi());
  const isAr = language === 'ar';

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selectedCode, setSelectedCode] = useState<string>(initialStateCode);
  const [selectedPkgId, setSelectedPkgId] = useState<'starter' | 'complete' | 'premium'>('complete');
  const [selectedAddons, setSelectedAddons] = useState<string[]>([]);
  const [companyName, setCompanyName] = useState('');
  const [businessActivity, setBusinessActivity] = useState('');
  const [saving, setSaving] = useState(false);
  const entityType = 'LLC';

  useEffect(() => {
    if (initialStateCode) {
      setSelectedCode(initialStateCode);
    }
  }, [initialStateCode, isOpen]);

  if (!isOpen) return null;

  const selectedState =
    US_STATES_PRICING.find(s => s.code === selectedCode) || US_STATES_PRICING[0];
  const selectedPkg =
    QABS_FORMATION_PKGS.find(p => p.id === selectedPkgId) || QABS_FORMATION_PKGS[1];

  const popularStates = US_STATES_PRICING.filter(s => s.tags.includes('popular'));
  const otherStates = US_STATES_PRICING.filter(s => !s.tags.includes('popular'));

  const availableAddons = QABS_FORMATION_ADDONS.filter(
    addon => selectedPkgId === 'starter' || !addon.starterOnly
  );

  const toggleAddon = (id: string) => {
    setSelectedAddons(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const selectedAddonNames = availableAddons
    .filter(addon => selectedAddons.includes(addon.id))
    .map(addon => isAr ? addon.nameAr : addon.nameEn);

  const handleSubmit = async () => {
    if (saving) return;
    if (!companyName.trim() || !businessActivity.trim()) {
      showToast(isAr ? 'أدخل اسم الشركة ووصف النشاط التجاري.' : 'Enter the company name and business activity.');
      return;
    }
    if (authStatus !== 'authenticated') {
      setAuthMode('login');
      setAuthModalOpen(true);
      showToast(isAr ? 'سجّل الدخول أولاً لحفظ طلب التأسيس.' : 'Sign in first to save the formation request.');
      return;
    }

    setSaving(true);
    try {
      const request = buildFormationServiceRequest({
        companyName,
        stateCode: selectedState.code,
        businessActivity,
        packageName: isAr ? selectedPkg.nameAr : selectedPkg.nameEn,
        addonNames: selectedAddonNames,
        language: isAr ? 'ar' : 'en',
        attemptId: crypto.randomUUID()
      });
      await api.createServiceRequest(request);
      showToast(isAr
        ? 'حُفظ طلب تأسيس LLC كمسودة على الخادم. لم يتم تقديم ملف حكومي أو تعيين وكيل أو تحصيل رسوم.'
        : 'The LLC formation request was saved as a server-side draft. No government filing, agent appointment, or payment was made.');
      onClose();
      setStep(1);
      setCompanyName('');
      setBusinessActivity('');
      setSelectedAddons([]);
      setSelectedPkgId('complete');
    } catch {
      showToast(isAr
        ? 'تعذر حفظ الطلب. تحقق من جلسة الدخول والبيانات ثم حاول مجدداً.'
        : 'The request could not be saved. Check your sign-in session and details, then try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
      <div className="bg-white dark:bg-[#082030] border-2 border-[#00A896]/40 rounded-2xl shadow-2xl max-w-3xl w-full max-h-[92vh] overflow-y-auto text-[#003445] dark:text-slate-100 flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-cyan-950/60 bg-[#F4FAFA] dark:bg-[#03131D]/80">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-gradient-to-br from-[#004457] to-[#00A896] text-white rounded-xl shadow-xs">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-black text-[#003445] dark:text-white">
                {isAr ? 'تأسيس الشركات الأمريكية | قبس QABS' : 'US Company Formation | QABS'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isAr
                  ? 'احفظ طلب تأسيس LLC كمسودة للمراجعة. لا يتم تقديم ملف حكومي أو تعيين وكيل أو تحصيل رسوم في المعاينة.'
                  : 'Save an LLC formation request as a review draft. No government filing, agent appointment, or payment is initiated in Preview.'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-[#003445] dark:hover:text-white rounded-lg hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Steps indicator */}
        <div className="flex items-center justify-between px-8 py-3 bg-white dark:bg-[#051724] border-b border-slate-200 dark:border-cyan-950/40 text-xs">
          <div className={`flex items-center gap-2 ${step >= 1 ? 'text-[#007F8B] dark:text-[#D4AF37] font-bold' : 'text-slate-400'}`}>
            <span className="w-5 h-5 rounded-full flex items-center justify-center border border-current text-[11px]">1</span>
            <span>{isAr ? 'الولاية والباقة' : 'State & Package'}</span>
          </div>
          <span className="text-slate-300 dark:text-slate-700">———</span>
          <div className={`flex items-center gap-2 ${step >= 2 ? 'text-[#007F8B] dark:text-[#D4AF37] font-bold' : 'text-slate-400'}`}>
            <span className="w-5 h-5 rounded-full flex items-center justify-center border border-current text-[11px]">2</span>
            <span>{isAr ? 'بيانات النشاط والملاك' : 'Business & Owners'}</span>
          </div>
          <span className="text-slate-300 dark:text-slate-700">———</span>
          <div className={`flex items-center gap-2 ${step >= 3 ? 'text-[#007F8B] dark:text-[#D4AF37] font-bold' : 'text-slate-400'}`}>
            <span className="w-5 h-5 rounded-full flex items-center justify-center border border-current text-[11px]">3</span>
            <span>{isAr ? 'المراجعة والحفظ' : 'Review & Save'}</span>
          </div>
        </div>

        {/* Form Body */}
        <div className="p-6 space-y-5 flex-1">
          {step === 1 && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Exact State Dropdown from portal.qabs1.store/workspace#/company-formation/new */}
                <div>
                  <label className="block text-xs font-extrabold text-[#003445] dark:text-slate-200 mb-1.5">
                    {isAr ? 'الولاية (50 ولاية أمريكية):' : 'State (50 US States):'}
                  </label>
                  <select
                    value={selectedCode}
                    onChange={e => setSelectedCode(e.target.value)}
                    className="w-full p-2.5 rounded-xl border-2 border-[#004457]/30 bg-[#F4FAFA] dark:bg-[#051724] text-xs font-extrabold text-[#003445] dark:text-white focus:outline-none focus:border-[#004457] cursor-pointer"
                  >
                    <optgroup label={isAr ? '⭐ الأكثر شعبية' : '⭐ Most popular'}>
                      {popularStates.map(st => (
                        <option key={st.code} value={st.code}>
                          {isAr ? st.nameAr : st.nameEn}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label={isAr ? 'كل الولايات (50)' : 'All states (50)'}>
                      {otherStates.map(st => (
                        <option key={st.code} value={st.code}>
                          {isAr ? st.nameAr : st.nameEn}
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </div>

                {/* Company Type */}
                <div>
                  <label className="block text-xs font-extrabold text-[#003445] dark:text-slate-200 mb-1.5">
                    {isAr ? 'نوع الشركة:' : 'Company Type:'}
                  </label>
                  <select
                    value="LLC"
                    disabled
                    className="w-full p-2.5 rounded-xl border-2 border-[#004457]/30 bg-[#F4FAFA] dark:bg-[#051724] text-xs font-extrabold text-[#003445] dark:text-white opacity-80 cursor-not-allowed"
                  >
                    <option value="LLC">{isAr ? 'LLC — مسؤولية محدودة' : 'LLC — Limited Liability'}</option>
                    <option value="C-CORP" disabled>{isAr ? 'C-Corp — غير متاح في مسار المعاينة' : 'C-Corp — not available in this Preview flow'}</option>
                  </select>
                </div>
              </div>

              {/* 3 Packages: Starter ($0), Complete ($299), Premium ($599) */}
              <div>
                <label className="block text-xs font-extrabold text-[#003445] dark:text-slate-200 mb-2">
                  {isAr ? 'الباقة:' : 'Select Package:'}
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {QABS_FORMATION_PKGS.map(pkg => {
                    const active = selectedPkgId === pkg.id;
                    return (
                      <div
                        key={pkg.id}
                        onClick={() => setSelectedPkgId(pkg.id)}
                        className={`p-3.5 rounded-xl border-2 cursor-pointer transition-all ${
                          active
                            ? 'border-[#004457] dark:border-[#D4AF37] bg-[#004457] text-white shadow-sm'
                            : 'border-slate-200 dark:border-slate-800 bg-[#F9FCFC] dark:bg-[#051724] text-[#003445] dark:text-slate-200'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-black">{isAr ? pkg.nameAr : pkg.nameEn}</span>
                          <span className={`text-[10px] font-bold ${active ? 'text-[#D4AF37]' : 'text-[#007F8B]'}`}>
                            {isAr ? 'يحدد بعد المراجعة' : 'Quoted after review'}
                          </span>
                        </div>
                        <p className={`text-[10px] mt-1 leading-relaxed ${active ? 'text-slate-200' : 'text-slate-500 dark:text-slate-400'}`}>
                          {isAr ? 'اختيار مبدئي لنطاق الخدمة؛ يُراجع السعر والمتطلبات قبل أي التزام.' : 'A preliminary scope preference; price and requirements are confirmed before any commitment.'}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Company Name Input */}
              <div>
                <label className="block text-xs font-extrabold text-[#003445] dark:text-slate-300 mb-1.5">
                  {isAr ? 'اسم الشركة المقترح (إنجليزي):' : 'Proposed Company Name (English):'}
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    required
                    placeholder="e.g. QABS GLOBAL COMMERCE"
                    value={companyName}
                    maxLength={160}
                    onChange={e => setCompanyName(e.target.value)}
                    className="flex-1 bg-[#F4FAFA] dark:bg-[#051724] border border-[#00A896]/40 rounded-xl px-3.5 py-2.5 text-sm text-[#003445] dark:text-white focus:outline-none focus:border-[#004457]"
                  />
                  <span className="px-3.5 py-2.5 bg-[#004457] text-white text-xs font-bold rounded-xl">
                    {entityType}
                  </span>
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-[#003445] dark:text-slate-300 mb-1">
                    {isAr ? 'وصف النشاط التجاري (مطلوب)' : 'Business Activity (Required)'}
                  </label>
                  <textarea
                    value={businessActivity}
                    onChange={e => setBusinessActivity(e.target.value)}
                    maxLength={750}
                    rows={4}
                    placeholder={isAr ? 'اشرح طبيعة نشاط الشركة والمنتجات أو الخدمات التي ستقدمها.' : 'Describe the company activity and the products or services it will provide.'}
                    className="w-full resize-y bg-[#F4FAFA] dark:bg-[#051724] border border-[#00A896]/40 rounded-lg px-3 py-2 text-sm text-[#003445] dark:text-white"
                  />
                </div>
                <div className="sm:col-span-2 p-3 rounded-lg border border-[#00A896]/30 bg-[#F4FAFA] dark:bg-[#051724] text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {isAr
                    ? 'بيانات المالك والهوية والمستندات ستُجمع لاحقاً عبر قناة آمنة معتمدة. اختيار الوكيل أو الباقة هنا لا يعيّن وكيلاً ولا يفعّل خدمة.'
                    : 'Owner identity and document details will be collected later through an approved secure channel. Package and agent selections here do not appoint an agent or activate a service.'}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-cyan-950/60 space-y-2.5">
                <div className="text-xs font-extrabold text-[#003445] dark:text-white">
                  {isAr ? 'إضافات اختيارية:' : 'Optional Add-ons:'}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {availableAddons.map(addon => {
                    const checked = selectedAddons.includes(addon.id);
                    return (
                      <label
                        key={addon.id}
                        className="flex items-center justify-between p-2.5 rounded-xl border border-[#00A896]/30 bg-[#F4FAFA] dark:bg-[#061B29] cursor-pointer text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleAddon(addon.id)}
                            className="accent-[#007F8B] w-4 h-4"
                          />
                          <span className="font-bold text-[#003445] dark:text-white">
                            {isAr ? addon.nameAr : addon.nameEn}
                          </span>
                        </div>
                        <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                          {isAr ? 'يحدد بعد المراجعة' : 'Quoted after review'}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div className="p-4 bg-[#F4FAFA] dark:bg-[#051724] border border-[#00A896]/40 rounded-xl space-y-2.5 text-xs">
                <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800">
                  <span className="text-slate-500">{isAr ? 'الاسم المقترح:' : 'Proposed Name:'}</span>
                  <span className="text-sm font-black text-[#004457] dark:text-[#D4AF37]">
                    {companyName.toUpperCase()} LLC
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">{isAr ? 'الولاية:' : 'State:'}</span>
                  <span className="font-bold text-[#003445] dark:text-white">
                    {isAr ? selectedState.nameAr : selectedState.nameEn}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">{isAr ? 'نوع الكيان:' : 'Entity Type:'}</span>
                  <span className="font-bold text-[#003445] dark:text-white">LLC</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">{isAr ? 'الباقة المطلوبة:' : 'Requested Package:'}</span>
                  <span className="font-bold text-[#003445] dark:text-white">
                    {isAr ? selectedPkg.nameAr : selectedPkg.nameEn}
                  </span>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <span className="shrink-0 text-slate-500">{isAr ? 'الإضافات:' : 'Add-ons:'}</span>
                  <span className="text-right font-bold text-[#003445] dark:text-white">
                    {selectedAddonNames.length ? selectedAddonNames.join(isAr ? '، ' : ', ') : (isAr ? 'لا توجد' : 'None')}
                  </span>
                </div>
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                  <span className="block text-slate-500 mb-1">{isAr ? 'النشاط التجاري:' : 'Business Activity:'}</span>
                  <p className="font-medium text-[#003445] dark:text-white whitespace-pre-wrap break-words">{businessActivity}</p>
                </div>
              </div>

              <div className="p-5 rounded-xl bg-gradient-to-r from-[#004457] to-[#006D77] text-white shadow-md">
                <span className="text-xs font-extrabold text-[#80E5D9] block">
                  {isAr ? 'مسودة للمراجعة فقط' : 'Review Draft Only'}
                </span>
                <p className="text-xs mt-2 leading-relaxed text-slate-100">
                  {isAr
                    ? 'سيتم تأكيد نطاق الخدمة والسعر والمتطلبات بعد المراجعة. لا يتم تقديم ملف حكومي أو تعيين وكيل مسجل أو طلب EIN أو تحصيل رسوم من هذه الشاشة.'
                    : 'Service scope, pricing, and requirements will be confirmed after review. This screen does not file with a government, appoint a registered agent, request an EIN, or collect payment.'}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div className="flex items-center justify-between px-6 py-4 bg-[#F4FAFA] dark:bg-[#03131D]/90 border-t border-slate-200 dark:border-cyan-950/60">
          {step > 1 ? (
            <button
              onClick={() => setStep((step - 1) as 1 | 2)}
              className="px-4 py-2 text-xs font-bold text-[#003445] dark:text-slate-200 bg-slate-200 dark:bg-slate-800 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              {isAr ? <ArrowRight className="w-3.5 h-3.5" /> : <ArrowLeft className="w-3.5 h-3.5" />}
              <span>{isAr ? 'رجوع' : 'Back'}</span>
            </button>
          ) : (
            <div />
          )}

          {step < 3 ? (
            <button
              disabled={(step === 1 && !companyName.trim()) || (step === 2 && !businessActivity.trim())}
              onClick={() => setStep((step + 1) as 2 | 3)}
              className="px-6 py-2.5 text-xs font-extrabold text-white bg-gradient-to-r from-[#004457] to-[#00A896] disabled:opacity-40 rounded-xl transition-all cursor-pointer flex items-center gap-1.5 shadow-sm"
            >
              <span>{isAr ? 'المتابعة' : 'Continue'}</span>
              {isAr ? <ArrowLeft className="w-3.5 h-3.5" /> : <ArrowRight className="w-3.5 h-3.5" />}
            </button>
          ) : (
            <button
              onClick={handleSubmit}
              disabled={saving}
              className="px-6 py-2.5 text-xs font-extrabold text-white bg-gradient-to-r from-[#00A896] to-[#007F8B] disabled:opacity-50 rounded-xl shadow-md transition-all cursor-pointer flex items-center gap-2"
            >
              <ShieldCheck className="w-4 h-4 text-white" />
              <span>{saving ? (isAr ? 'جارٍ الحفظ...' : 'Saving...') : (isAr ? 'حفظ مسودة الطلب' : 'Save Request Draft')}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
