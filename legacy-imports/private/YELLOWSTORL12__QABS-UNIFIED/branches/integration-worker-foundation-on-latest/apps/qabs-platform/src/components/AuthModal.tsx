import React, { useState } from 'react';
import { useApp } from '../context/AppContext.tsx';
import { X, Lock, Mail, User, Building, KeyRound, AlertTriangle } from 'lucide-react';

export const AuthModal: React.FC = () => {
  const {
    language,
    authModalOpen,
    setAuthModalOpen,
    authMode,
    setAuthMode,
    login,
    register,
    requestPasswordReset,
    resendVerification
  } = useApp();

  const isAr = language === 'ar';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [companyName, setCompanyName] = useState('');

  if (!authModalOpen) return null;

  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;
    login(email, password, 'merchant');
  };

  const handleRegisterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !name) return;
    register(name, email, password, companyName || 'QABS Merchant LLC', 'merchant');
  };

  const handleRecoverSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;
    requestPasswordReset(email);
  };

  const handleResendVerification = () => {
    if (!email) return;
    resendVerification(email);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
      <div className="bg-[#082030] border border-cyan-950/80 rounded-xl shadow-2xl max-w-md w-full text-slate-100 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-cyan-950/60 bg-[#03131D]/80">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-[#D4AF37]/10 text-[#D4AF37] rounded-lg border border-[#D4AF37]/20">
              <Lock className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">
                {authMode === 'login'
                  ? isAr
                    ? 'تسجيل الدخول إلى حساب العميل'
                    : 'Customer Sign In'
                  : authMode === 'register'
                  ? isAr
                    ? 'إنشاء حساب عميل جديد'
                    : 'Create Customer Account'
                  : isAr
                  ? 'استعادة كلمة المرور'
                  : 'Recover Password'}
              </h2>
              <p className="text-[11px] text-slate-400">
                {isAr ? 'بوابة عملاء وتجار منصة قبس الرقمية' : 'QABS Client & Merchant Portal'}
              </p>
            </div>
          </div>
          <button
            onClick={() => setAuthModalOpen(false)}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab switcher */}
        <div className="flex border-b border-cyan-950/40 bg-[#051724] text-xs">
          <button
            onClick={() => setAuthMode('login')}
            className={`flex-1 py-2.5 font-medium transition-colors cursor-pointer text-center ${
              authMode === 'login'
                ? 'text-[#D4AF37] border-b-2 border-[#D4AF37] font-bold bg-[#082030]'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            {isAr ? 'تسجيل الدخول' : 'Sign In'}
          </button>
          <button
            onClick={() => setAuthMode('register')}
            className={`flex-1 py-2.5 font-medium transition-colors cursor-pointer text-center ${
              authMode === 'register'
                ? 'text-[#D4AF37] border-b-2 border-[#D4AF37] font-bold bg-[#082030]'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            {isAr ? 'حساب جديد' : 'Register'}
          </button>
          <button
            onClick={() => setAuthMode('recover')}
            className={`flex-1 py-2.5 font-medium transition-colors cursor-pointer text-center ${
              authMode === 'recover'
                ? 'text-[#D4AF37] border-b-2 border-[#D4AF37] font-bold bg-[#082030]'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            {isAr ? 'استعادة الرمز' : 'Recovery'}
          </button>
        </div>

        {/* Body forms */}
        <div className="p-6">
          {authMode === 'login' && (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  {isAr ? 'البريد الإلكتروني' : 'Email Address'}
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                  <input
                    type="email"
                    required
                    placeholder="customer@qabs1.store"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    className="w-full bg-[#051724] border border-cyan-950 rounded-lg pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-[#D4AF37]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  {isAr ? 'كلمة المرور' : 'Password'}
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                  <input
                    type="password"
                    required
                    placeholder="••••••••"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    className="w-full bg-[#051724] border border-cyan-950 rounded-lg pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-[#D4AF37]"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 bg-gradient-to-r from-[#D4AF37] to-[#F3E5AB] text-slate-950 font-bold rounded-lg text-xs hover:from-[#C59B27] hover:to-[#E5D28A] transition-all cursor-pointer shadow-md"
              >
                {isAr ? 'تسجيل الدخول إلى البوابة' : 'Sign In to Portal'}
              </button>
            </form>
          )}

          {authMode === 'register' && (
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
                    placeholder={isAr ? 'محمد الخالدي' : 'Mohammed Al-Khaledi'}
                    value={name}
                    onChange={e => setName(e.target.value)}
                    className="w-full bg-[#051724] border border-cyan-950 rounded-lg pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-[#00A389]"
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
                    placeholder="founder@company.com"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    className="w-full bg-[#051724] border border-cyan-950 rounded-lg pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-[#00A389]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  {isAr ? 'اسم الشركة أو الكيان المطلوب' : 'Company or Brand Name'}
                </label>
                <div className="relative">
                  <Building className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    placeholder="e.g. Atlas Ventures LLC"
                    value={companyName}
                    onChange={e => setCompanyName(e.target.value)}
                    className="w-full bg-[#051724] border border-cyan-950 rounded-lg pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-[#00A389]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  {isAr ? 'كلمة المرور' : 'Password'}
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
                  <input
                    type="password"
                    required
                    minLength={12}
                    placeholder="••••••••"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    className="w-full bg-[#051724] border border-cyan-950 rounded-lg pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-[#00A389]"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 bg-gradient-to-r from-[#00A389] to-[#2DD4BF] text-slate-950 font-bold rounded-lg text-xs hover:from-[#008F78] hover:to-[#14B8A6] transition-all cursor-pointer shadow-md"
              >
                {isAr ? 'إنشاء حساب عميل جديد' : 'Create Customer Account'}
              </button>
            </form>
          )}

          {authMode === 'recover' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs leading-6 text-amber-100">
                {isAr
                  ? 'أدخل بريد حسابك لإرسال رابط استعادة كلمة المرور أو إعادة إرسال رسالة تفعيل الحساب. لا يتم كشف ما إذا كان البريد مسجلاً.'
                  : 'Enter your account email to request a password reset or resend account verification. The response does not reveal whether the address is registered.'}
              </div>
              <form onSubmit={handleRecoverSubmit} className="space-y-3">
                <label className="block text-xs font-semibold text-slate-300">
                  {isAr ? 'البريد الإلكتروني' : 'Email Address'}
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="customer@example.com"
                  className="w-full rounded-lg border border-cyan-950 bg-[#051724] px-3 py-3 text-xs text-white outline-none focus:border-[#D4AF37]"
                />
                <button
                  type="submit"
                  className="w-full rounded-lg bg-gradient-to-r from-[#D4AF37] to-[#F3E5AB] py-2.5 text-xs font-bold text-slate-950"
                >
                  {isAr ? 'إرسال رابط استعادة كلمة المرور' : 'Send Password Reset Link'}
                </button>
              </form>
              <button
                type="button"
                onClick={handleResendVerification}
                className="w-full rounded-lg border border-[#D4AF37]/50 py-2.5 text-xs font-bold text-[#D4AF37] hover:bg-[#D4AF37]/10"
              >
                {isAr ? 'إعادة إرسال رسالة تأكيد البريد' : 'Resend Verification Email'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
