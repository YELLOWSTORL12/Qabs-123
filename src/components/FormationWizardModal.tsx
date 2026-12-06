import React, { useEffect, useRef, useState } from 'react';
import { useApp } from '../context/AppContext.tsx';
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

const newAttemptId = () => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  if (typeof crypto === 'undefined' || typeof crypto.getRandomValues !== 'function') {
    throw new Error('secure_random_unavailable');
  }
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};

export const FormationWizardModal: React.FC<FormationWizardModalProps> = ({
  isOpen,
  onClose,
  initialStateCode = 'WY'
}) => {
  const { language, user, showToast, submitFormationSelection } = useApp();
  const isAr = language === 'ar';

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selectedCode, setSelectedCode] = useState<string>(initialStateCode);
  const [selectedPkgId, setSelectedPkgId] = useState<'starter' | 'complete' | 'premium'>('complete');
  const [selectedAddons, setSelectedAddons] = useState<string[]>([]);
  const [companyName, setCompanyName] = useState('');
  const [activity, setActivity] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const attemptIdRef = useRef<string>(newAttemptId());

  const renewAttempt = () => {
    attemptIdRef.current = newAttemptId();
    setSubmitError(null);
  };

  useEffect(() => {
    if (!isOpen) return;
    setStep(1);
    setSelectedCode(initialStateCode || 'WY');
    setSelectedPkgId('complete');
    setSelectedAddons([]);
    setCompanyName('');
    setActivity('');
    setSubmitError(null);
    setSubmitting(false);
    attemptIdRef.current = newAttemptId();
  }, [initialStateCode, isOpen]);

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
    renewAttempt();
    setSelectedAddons(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const addonsTotal = availableAddons
    .filter(a => selectedAddons.includes(a.id))
    .reduce((sum, a) => sum + a.price, 0);
  const serviceTotal = selectedPkg.price + addonsTotal;
  const grandTotal = serviceTotal + selectedState.stateFilingFee;

  const handleSubmit = async () => {
    if (submitting) return;
    if (user.id === 'guest' || !user.id) {
      setSubmitError(isAr ? 'سجّل الدخول أولاً لحفظ المسودة.' : 'Sign in before saving this draft.');
      return;
    }
    if (companyName.trim().length < 2 || !activity.trim()) {
      setSubmitError(isAr ? 'أدخل اسم الشركة ووصف النشاط.' : 'Enter a company name and business activity.');
      return;
    }

    setSubmitting(true);
    setSubmitError(null);
    try {
      const result = await submitFormationSelection({
        attempt_id: attemptIdRef.current,
        entity: 'LLC',
        state: selectedCode,
        company_name: companyName.trim().toUpperCase(),
        activity: activity.trim(),
        package: selectedPkgId,
        addons: selectedAddons
      });

      showToast(isAr
        ? `تم حفظ اختيار LLC كمسودة في حسابك (رقم ${result.id}). لم يتم الدفع أو تقديم طلب للولاية.`
        : `LLC selection saved as a draft (${result.id}). No payment or state filing has occurred.`);
      setStep(1);
      setCompanyName('');
      setActivity('');
      setSelectedAddons([]);
      attemptIdRef.current = newAttemptId();
      onClose();
    } catch {
      setSubmitError(isAr
        ? 'تعذر حفظ المسودة. تأكد من أن بريدك موثّق وأن جلستك ما تزال صالحة، ثم حاول مجدداً.'
        : 'Could not save the draft. Confirm your email is verified and your session is active, then try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen || !user.id || user.id === 'guest') return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
      <div className="bg-white dark:bg-[#082030] border-2 border-[#00A896]/40 rounded-2xl shadow-2xl max-w-3xl w-full max-h-[92vh] overflow-y-auto text-[#003445] dark:text-slate-100 flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-cyan-950/60 bg-[#F4FAFA] dark:bg-[#03131D]/80">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-gradient-to-br from-[#004457] to-[#00A896] text-white rounded-xl shadow-xs">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-black text-[#003445] dark:text-white">
                {isAr ? 'مسودة طلب تأسيس LLC | قبس QABS' : 'US LLC Formation Draft | QABS'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isAr
                  ? 'يُحفظ اختيارك كمسودة فقط؛ لا يتم الدفع أو الإيداع القانوني أو إصدار المستندات في هذه الخطوة.'
                  : 'This saves a draft selection only; no payment, legal filing, or document issuance occurs here.'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-[#003445] dark:hover:text-white rounded-lg hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label={isAr ? 'إغلاق' : 'Close'}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex items-center justify-between px-8 py-3 bg-white dark:bg-[#051724] border-b border-slate-200 dark:border-cyan-950/40 text-xs">
          <div className={`flex items-center gap-2 ${step >= 1 ? 'text-[#007F8B] dark:text-[#D4AF37] font-bold' : 'text-slate-400'}`}>
            <span className="w-5 h-5 rounded-full flex items-center justify-center border border-current text-[11px]">1</span>
            <span>{isAr ? 'الولاية والباقة' : 'State & Package'}</span>
          </div>
          <span className="text-slate-300 dark:text-slate-700">———</span>
          <div className={`flex items-center gap-2 ${step >= 2 ? 'text-[#007F8B] dark:text-[#D4AF37] font-bold' : 'text-slate-400'}`}>
            <span className="w-5 h-5 rounded-full flex items-center justify-center border border-current text-[11px]">2</span>
            <span>{isAr ? 'وصف النشاط والإضافات' : 'Activity & Add-ons'}</span>
          </div>
          <span className="text-slate-300 dark:text-slate-700">———</span>
          <div className={`flex items-center gap-2 ${step >= 3 ? 'text-[#007F8B] dark:text-[#D4AF37] font-bold' : 'text-slate-400'}`}>
            <span className="w-5 h-5 rounded-full flex items-center justify-center border border-current text-[11px]">3</span>
            <span>{isAr ? 'مراجعة المسودة' : 'Review Draft'}</span>
          </div>
        </div>

        <div className="p-6 space-y-5 flex-1">
          <div className="p-3 rounded-xl border border-amber-300/70 bg-amber-50 dark:bg-amber-950/30 text-amber-950 dark:text-amber-100 text-xs leading-relaxed">
            {isAr
              ? 'تنبيه: رسوم الولاية المعروضة تقديرية وغير متحقق منها. حفظ المسودة لا يعني قبول الاسم أو توفر الوكيل المسجل أو بدء التأسيس، ولا يتم تحصيل أي مبلغ.'
              : 'Notice: state fees shown are estimates and have not been verified. Saving a draft does not reserve a name, assign a registered agent, start formation, or collect payment.'}
          </div>

          {submitError && (
            <div role="alert" className="p-3 rounded-xl border border-red-300 bg-red-50 dark:bg-red-950/30 text-red-800 dark:text-red-200 text-xs font-bold">
              {submitError}
            </div>
          )}

          {step === 1 && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-extrabold text-[#003445] dark:text-slate-200 mb-1.5">
                    {isAr ? 'ولاية التأسيس (الرسوم تقديرية):' : 'Formation State (estimated fees):'}
                  </label>
                  <select
                    value={selectedCode}
                    onChange={e => { renewAttempt(); setSelectedCode(e.target.value); }}
                    className="w-full p-2.5 rounded-xl border-2 border-[#004457]/30 bg-[#F4FAFA] dark:bg-[#051724] text-xs font-extrabold text-[#003445] dark:text-white focus:outline-none focus:border-[#004457] cursor-pointer"
                  >
                    <optgroup label={isAr ? '⭐ الأكثر شعبية' : '⭐ Most popular'}>
                      {popularStates.map(st => (
                        <option key={st.code} value={st.code}>
                          {isAr ? `${st.nameAr} — تقديري $${st.stateFilingFee}` : `${st.nameEn} — est. $${st.stateFilingFee}`}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label={isAr ? 'كل الولايات (50)' : 'All states (50)'}>
                      {otherStates.map(st => (
                        <option key={st.code} value={st.code}>
                          {isAr ? `${st.nameAr} — تقديري $${st.stateFilingFee}` : `${st.nameEn} — est. $${st.stateFilingFee}`}
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-[#003445] dark:text-slate-200 mb-1.5">
                    {isAr ? 'نوع الكيان المتاح في المعاينة:' : 'Entity currently available in preview:'}
                  </label>
                  <div className="w-full p-2.5 rounded-xl border-2 border-[#004457]/30 bg-[#F4FAFA] dark:bg-[#051724] text-xs font-extrabold text-[#003445] dark:text-white">
                    LLC — Limited Liability Company
                  </div>
                  <p className="text-[10px] text-slate-500 mt-1">
                    {isAr ? 'طلبات C-Corp تتطلب مراجعة يدوية ولا تُرسل عبر هذه الواجهة.' : 'C-Corp requests require manual review and are not submitted through this form.'}
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-xs font-extrabold text-[#003445] dark:text-slate-200 mb-2">
                  {isAr ? 'الباقة:' : 'Select Package:'}
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {QABS_FORMATION_PKGS.map(pkg => {
                    const active = selectedPkgId === pkg.id;
                    return (
                      <button
                        type="button"
                        key={pkg.id}
                        onClick={() => {
                          renewAttempt();
                          setSelectedPkgId(pkg.id as 'starter' | 'complete' | 'premium');
                          if (pkg.id !== 'starter') {
                            setSelectedAddons(prev => prev.filter(id => !['ein', 'operating_agreement'].includes(id)));
                          }
                        }}
                        className={`text-left p-3.5 rounded-xl border-2 cursor-pointer transition-all ${
                          active
                            ? 'border-[#004457] dark:border-[#D4AF37] bg-[#004457] text-white shadow-sm'
                            : 'border-slate-200 dark:border-slate-800 bg-[#F9FCFC] dark:bg-[#051724] text-[#003445] dark:text-slate-200'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-black">{isAr ? pkg.nameAr : pkg.nameEn}</span>
                          <span className={`text-sm font-black tabular-nums ${active ? 'text-[#D4AF37]' : 'text-[#007F8B]'}`}>
                            ${pkg.price}
                          </span>
                        </div>
                        <p className={`text-[10px] mt-1 leading-relaxed ${active ? 'text-slate-200' : 'text-slate-500 dark:text-slate-400'}`}>
                          {isAr ? pkg.descAr : pkg.descEn}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-extrabold text-[#003445] dark:text-slate-300 mb-1.5">
                  {isAr ? 'اسم الشركة المقترح (بالإنجليزية):' : 'Proposed Company Name (English):'}
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    required
                    maxLength={160}
                    placeholder="e.g. QABS GLOBAL COMMERCE"
                    value={companyName}
                    onChange={e => { renewAttempt(); setCompanyName(e.target.value); }}
                    className="flex-1 bg-[#F4FAFA] dark:bg-[#051724] border border-[#00A896]/40 rounded-xl px-3.5 py-2.5 text-sm text-[#003445] dark:text-white focus:outline-none focus:border-[#004457]"
                  />
                  <span className="px-3.5 py-2.5 bg-[#004457] text-white text-xs font-bold rounded-xl">LLC</span>
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-[#003445] dark:text-slate-300 mb-1.5">
                  {isAr ? 'وصف النشاط التجاري المقترح:' : 'Describe the proposed business activity:'}
                </label>
                <textarea
                  required
                  maxLength={1500}
                  rows={5}
                  value={activity}
                  onChange={e => { renewAttempt(); setActivity(e.target.value); }}
                  placeholder={isAr ? 'مثال: تجارة إلكترونية وتطوير خدمات رقمية...' : 'Example: E-commerce and digital services...'}
                  className="w-full bg-[#F4FAFA] dark:bg-[#051724] border border-[#00A896]/40 rounded-xl px-3.5 py-3 text-sm text-[#003445] dark:text-white focus:outline-none focus:border-[#004457] resize-y"
                />
                <p className="text-[10px] text-slate-500 mt-1">{activity.length}/1500</p>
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
                        <span className="font-mono font-extrabold text-[#007F8B] dark:text-[#D4AF37]">
                          ${addon.price}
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
                  <span className="text-sm font-black text-[#004457] dark:text-[#D4AF37]">{companyName.trim().toUpperCase()} LLC</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">{isAr ? 'الولاية:' : 'State:'}</span>
                  <span className="font-bold text-[#003445] dark:text-white">{isAr ? selectedState.nameAr : selectedState.nameEn}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">{isAr ? 'الباقة:' : 'Package:'}</span>
                  <span className="font-bold text-[#003445] dark:text-white">{isAr ? selectedPkg.nameAr : selectedPkg.nameEn} (${selectedPkg.price})</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">{isAr ? 'رسوم الولاية التقديرية:' : 'Estimated state fee:'}</span>
                  <span className="font-mono font-bold text-[#003445] dark:text-white">${selectedState.stateFilingFee}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">{isAr ? 'أتعاب الخدمة والإضافات:' : 'Service fees and add-ons:'}</span>
                  <span className="font-mono font-bold text-[#003445] dark:text-white">${serviceTotal}</span>
                </div>
              </div>

              <div className="p-5 rounded-xl bg-gradient-to-r from-[#004457] to-[#006D77] text-white flex items-center justify-between shadow-md">
                <div>
                  <span className="text-xs font-extrabold text-[#80E5D9] block">
                    {isAr ? 'التقدير المبدئي غير الملزم:' : 'Non-binding estimate:'}
                  </span>
                  <p className="text-[11px] text-slate-200">
                    {isAr
                      ? 'لا تُعد هذه القيمة فاتورة أو مبلغاً مستحقاً؛ رسوم الولاية غير متحقق منها.'
                      : 'This is not an invoice or amount due; state fees have not been verified.'}
                  </p>
                </div>
                <span className="text-3xl font-black text-white tabular-nums">${grandTotal}</span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {isAr
                  ? 'بعد الحفظ ستظهر المسودة في حسابك. لا يتم تعيين وكيل مسجل أو جمع مستندات أو بدء إجراء حكومي.'
                  : 'After saving, the draft is recorded in your account. No registered agent is assigned, no documents are collected, and no government filing starts.'}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between px-6 py-4 bg-[#F4FAFA] dark:bg-[#03131D]/90 border-t border-slate-200 dark:border-cyan-950/60">
          {step > 1 ? (
            <button
              onClick={() => { setSubmitError(null); setStep((step - 1) as 1 | 2); }}
              className="px-4 py-2 text-xs font-bold text-[#003445] dark:text-slate-200 bg-slate-200 dark:bg-slate-800 rounded-lg flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              {isAr ? <ArrowRight className="w-3.5 h-3.5" /> : <ArrowLeft className="w-3.5 h-3.5" />}
              <span>{isAr ? 'رجوع' : 'Back'}</span>
            </button>
          ) : <div />}

          {step < 3 ? (
            <button
              disabled={(step === 1 && companyName.trim().length < 2) || (step === 2 && !activity.trim())}
              onClick={() => { setSubmitError(null); setStep((step + 1) as 2 | 3); }}
              className="px-6 py-2.5 text-xs font-extrabold text-white bg-gradient-to-r from-[#004457] to-[#00A896] disabled:opacity-40 rounded-xl transition-all cursor-pointer flex items-center gap-1.5 shadow-sm"
            >
              <span>{isAr ? 'المتابعة' : 'Continue'}</span>
              {isAr ? <ArrowLeft className="w-3.5 h-3.5" /> : <ArrowRight className="w-3.5 h-3.5" />}
            </button>
          ) : (
            <button
              onClick={() => void handleSubmit()}
              disabled={submitting}
              className="px-6 py-2.5 text-xs font-extrabold text-white bg-gradient-to-r from-[#00A896] to-[#007F8B] disabled:opacity-50 rounded-xl shadow-md transition-all cursor-pointer flex items-center gap-2"
            >
              <ShieldCheck className="w-4 h-4 text-white" />
              <span>{submitting ? (isAr ? 'جارٍ حفظ المسودة...' : 'Saving draft...') : (isAr ? 'حفظ المسودة' : 'Save Draft Selection')}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
