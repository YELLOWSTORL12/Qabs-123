import React, { useEffect, useState } from 'react';
import { createStudioApi } from '../services/studioApi.mjs';
import { useApp } from '../context/AppContext.tsx';
import { X, Lock, Mail, User, Building, ShieldCheck, CheckCircle2 } from 'lucide-react';

const studioApi = createStudioApi();

export const AuthModal: React.FC = () => {
  const {
    language,
    authModalOpen,
    setAuthModalOpen,
    authMode,
    setAuthMode,
    login,
    register,
    showToast,
    requestPasswordReset
  } = useApp();

  const isAr = language === 'ar';

  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [password, setPassword] = useState('');
  const [resetSent, setResetSent] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [authFeatures, setAuthFeatures] = useState({ loaded: false, registration: false, passwordRecovery: false });

  useEffect(() => {
    if (!authModalOpen) return;
    let active = true;
    studioApi.config().then(config => {
      if (!active) return;
      const registration = config?.registration === true;
      const passwordRecovery = config?.passwordRecovery === true;
      setAuthFeatures({ loaded: true, registration, passwordRecovery });
      if (!registration && !passwordRecovery) setAuthMode('login');
    }).catch(() => {
      if (active) {
        setAuthFeatures({ loaded: true, registration: false, passwordRecovery: false });
        setAuthMode('login');
      }
    });
    return () => { active = false; };
  }, [authModalOpen]);

  if (!authModalOpen) return null;

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || isSubmitting) return;
    setIsSubmitting(true);
    try { await login(email, password); } finally { setIsSubmitting(false); }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !name || isSubmitting) return;
    setIsSubmitting(true);
    try { await register(name, email, companyName.trim(), password); } finally { setIsSubmitting(false); }
  };

  const handleRecoverSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || isSubmitting) return;
    setIsSubmitting(true);
    setResetSent(false);
    try { setResetSent(await requestPasswordReset(email)); } finally { setIsSubmitting(false); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in" dir={isAr ? 'rtl' : 'ltr'}>
      <div role="dialog" aria-modal="true" aria-labelledby="qabs-auth-title" className="bg-[#082030] border border-cyan-950/80 rounded-xl shadow-2xl max-w-md w-full text-slate-100 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-cyan-950/60 bg-[#03131D]/80">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-[#D4AF37]/10 text-[#D4AF37] rounded-lg border border-[#D4AF37]/20">
              <Lock className="w-4 h-4" />
            </div>
            <div>
              <h2 id="qabs-auth-title" className="text-sm font-bold text-white">
                {authMode === 'login'
                  ? isAr
                    ? 'تسجيل الدخول إلى منصة قبس'
                    : 'Sign In to QABS'
                  : authMode === 'register'
                  ? isAr
                    ? 'إنشاء حساب جديد'
                    : 'Create QABS Account'
                  : isAr
                  ? 'استعادة كلمة المرور'
                  : 'Recover Password'}
              </h2>
              <p className="text-[11px] text-slate-400">
                {isAr ? 'مصادقة آمنة عبر جلسة الخادم' : 'Secure server-side session authentication'}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label={isAr ? 'إغلاق نافذة المصادقة' : 'Close authentication dialog'}
            onClick={() => setAuthModalOpen(false)}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab switcher */}
        <div className="flex border-b border-cyan-950/40 bg-[#051724] text-xs">
          <button
            type="button"
            onClick={() => setAuthMode('login')}
            className={`flex-1 py-2.5 font-medium transition-colors cursor-pointer text-center ${
              authMode === 'login'
                ? 'text-[#D4AF37] border-b-2 border-[#D4AF37] font-bold bg-[#082030]'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            {isAr ? 'تسجيل الدخول' : 'Sign In'}
          </button>
          {authFeatures.registration && <button
            type="button"
            onClick={() => setAuthMode('register')}
            className={`flex-1 py-2.5 font-medium transition-colors cursor-pointer text-center ${
              authMode === 'register'
                ? 'text-[#00A389] border-b-2 border-[#00A389] font-bold bg-[#082030]'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            {isAr ? 'حساب جديد' : 'Register'}
          </button>}
          {authFeatures.passwordRecovery && <button
            type="button"
            onClick={() => setAuthMode('recover')}
            className={`flex-1 py-2.5 font-medium transition-colors cursor-pointer text-center ${
              authMode === 'recover'
                ? 'text-cyan-400 border-b-2 border-cyan-400 font-bold bg-[#082030]'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            {isAr ? 'استعادة' : 'Recover'}
          </button>}
        </div>

        {/* Form Body */}
        <div className="p-6 space-y-4">
          {!authFeatures.loaded && <p className="text-center text-xs text-slate-400">{isAr ? 'جارٍ التحقق من خدمات الحساب...' : 'Checking account services...'}</p>}
          {authFeatures.loaded && authMode === 'login' && (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  {isAr ? 'البريد الإلكتروني' : 'Email Address'}
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                  <input
                    type="email"
                    required
                    placeholder="name@example.com"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    className="w-full bg-[#051724] border border-cyan-950 rounded-lg pl-9 pr-3 py-2 text-xs text-white focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  {isAr ? 'كلمة المرور' : 'Password'}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                  <input
                    type="password"
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    className="w-full bg-[#051724] border border-cyan-950 rounded-lg pl-9 pr-3 py-2 text-xs text-white focus:outline-none focus:border-[#D4AF37]"
                  />
                </div>
              </div>


              <button
                type="submit"
                disabled={isSubmitting}
                aria-busy={isSubmitting}
                className="w-full py-2.5 bg-gradient-to-r from-[#D4AF37] to-[#F3E5AB] text-slate-950 font-bold rounded-lg text-xs hover:from-[#C59B27] hover:to-[#E5D28A] transition-all cursor-pointer shadow-md"
              >
                {isSubmitting ? (isAr ? 'جارٍ تسجيل الدخول...' : 'Signing in...') : (isAr ? 'تسجيل الدخول' : 'Sign In Now')}
              </button>
            </form>
          )}

          {authFeatures.loaded && authFeatures.registration && authMode === 'register' && (
            <form onSubmit={handleRegisterSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  {isAr ? 'الاسم الكامل' : 'Full Name'}
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    required
                    placeholder={isAr ? 'عبدالله محمد' : 'Abdullah Mohammed'}
                    value={name}
                    onChange={e => setName(e.target.value)}
                    className="w-full bg-[#051724] border border-cyan-950 rounded-lg pl-9 pr-3 py-2 text-xs text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  {isAr ? 'البريد الإلكتروني' : 'Email Address'}
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                  <input
                    type="email"
                    required
                    placeholder="name@company.com"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    className="w-full bg-[#051724] border border-cyan-950 rounded-lg pl-9 pr-3 py-2 text-xs text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  {isAr ? 'اسم النشاط أو العلامة التجارية (اختياري)' : 'Business or brand name (optional)'}
                </label>
                <div className="relative">
                  <Building className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    placeholder={isAr ? 'مثال: متجر الأفق' : 'e.g. Horizon Store'}
                    value={companyName}
                    onChange={e => setCompanyName(e.target.value)}
                    className="w-full bg-[#051724] border border-cyan-950 rounded-lg pl-9 pr-3 py-2 text-xs text-white"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  {isAr ? 'كلمة المرور (12 حرفاً على الأقل)' : 'Password (at least 12 characters)'}
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                  <input
                    type="password"
                    required
                    minLength={12}
                    autoComplete="new-password"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    className="w-full bg-[#051724] border border-cyan-950 rounded-lg pl-9 pr-3 py-2 text-xs text-white"
                  />
                </div>
              </div>


              <button
                type="submit"
                disabled={isSubmitting}
                aria-busy={isSubmitting}
                className="w-full py-2.5 bg-gradient-to-r from-[#00A389] to-[#2DD4BF] text-slate-950 font-bold rounded-lg text-xs hover:from-[#008F78] hover:to-[#14B8A6] transition-all cursor-pointer shadow-md"
              >
                {isSubmitting ? (isAr ? 'جارٍ إنشاء الحساب...' : 'Creating account...') : (isAr ? 'إنشاء الحساب وبدء التجربة' : 'Create Free Account')}
              </button>
            </form>
          )}

          {authFeatures.loaded && authFeatures.passwordRecovery && authMode === 'recover' && (
            <form onSubmit={handleRecoverSubmit} className="space-y-4">
              <p className="text-xs text-slate-300 leading-relaxed">
                {isAr
                  ? 'أدخل بريد حسابك. إذا كان الحساب موجوداً وكان إرسال البريد متاحاً، فسيصلك رابط صالح لمدة 15 دقيقة.'
                  : 'Enter your account email. If the account exists and email delivery is available, a 15-minute reset link will be sent.'}
              </p>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  {isAr ? 'البريد الإلكتروني' : 'Email Address'}
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                  <input
                    type="email"
                    required
                    placeholder="user@example.com"
                    value={email}
                    onChange={e => { setEmail(e.target.value); setResetSent(false); }}
                    className="w-full bg-[#051724] border border-cyan-950 rounded-lg pl-9 pr-3 py-2 text-xs text-white"
                  />
                </div>
              </div>

              {resetSent && (
                <div className="p-3 bg-emerald-950/60 border border-emerald-800 text-emerald-300 rounded-lg text-xs flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{isAr ? 'تم قبول الطلب. إذا كان الحساب موجوداً، فتحقق من بريدك الوارد والرسائل غير المرغوب فيها.' : 'Request accepted. If the account exists, check your inbox and spam folder.'}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                aria-busy={isSubmitting}
                className="w-full py-2.5 bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold rounded-lg text-xs transition-colors cursor-pointer"
              >
                {isSubmitting ? (isAr ? 'جارٍ إرسال الطلب...' : 'Sending request...') : (isAr ? 'إرسال رابط الاستعادة' : 'Send Recovery Link')}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
