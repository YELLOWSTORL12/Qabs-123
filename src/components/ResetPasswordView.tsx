import React, { useState } from 'react';
import { Lock, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';

type Props = { token: string; onBackToLogin: () => void };

export const ResetPasswordView: React.FC<Props> = ({ token, onBackToLogin }) => {
  const { language, resetPassword } = useApp();
  const isAr = language === 'ar';
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [complete, setComplete] = useState(false);
  const [failed, setFailed] = useState(false);
  const validToken = /^[a-f0-9]{64}$/i.test(token);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!validToken || password.length < 12 || password.length > 128 || password !== confirmation || submitting) return;
    setSubmitting(true);
    setFailed(false);
    try {
      const changed = await resetPassword(token, password);
      setComplete(changed);
      setFailed(!changed);
      if (changed) { setPassword(''); setConfirmation(''); window.history.replaceState(null, '', window.location.pathname + window.location.search); }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main dir={isAr ? 'rtl' : 'ltr'} className="min-h-screen bg-[#03131D] text-slate-100 flex items-center justify-center p-4">
      <section className="w-full max-w-md rounded-2xl border border-[#D4AF37]/30 bg-[#082030] p-7 shadow-2xl">
        <div className="mb-5 flex items-center gap-3">
          <div className="rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/10 p-3 text-[#D4AF37]"><ShieldCheck className="h-6 w-6" /></div>
          <div>
            <h1 className="text-lg font-bold">{isAr ? 'إعادة تعيين كلمة المرور' : 'Reset your password'}</h1>
            <p className="text-xs text-slate-400">{isAr ? 'رابط آمن لمرة واحدة وصالح لمدة محدودة' : 'Secure single-use link, valid for a limited time'}</p>
          </div>
        </div>
        {!validToken ? (
          <div role="alert" className="rounded-lg border border-red-500/40 bg-red-950/30 p-4 text-sm text-red-200">
            {isAr ? 'رابط الاستعادة غير صالح. اطلب رابطاً جديداً من صفحة تسجيل الدخول.' : 'This reset link is invalid. Request a new link from sign in.'}
          </div>
        ) : complete ? (
          <div className="space-y-4">
            <p role="status" className="text-sm text-emerald-300">{isAr ? 'تم تغيير كلمة المرور وإبطال الجلسات السابقة.' : 'Your password was changed and previous sessions were revoked.'}</p>
            <button onClick={onBackToLogin} className="w-full rounded-lg bg-gradient-to-r from-[#D4AF37] to-[#F3E5AB] px-4 py-3 text-sm font-bold text-slate-950">{isAr ? 'العودة لتسجيل الدخول' : 'Return to sign in'}</button>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <label className="block text-xs font-semibold text-slate-300">
              {isAr ? 'كلمة المرور الجديدة' : 'New password'}
              <span className="relative mt-2 block">
                <Lock className="absolute left-3 top-3 h-4 w-4 text-slate-500" />
                <input type="password" required minLength={12} maxLength={128} autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} className="w-full rounded-lg border border-cyan-950 bg-[#051724] py-3 pl-10 pr-3 text-sm text-white outline-none focus:border-[#D4AF37]" />
              </span>
            </label>
            <label className="block text-xs font-semibold text-slate-300">
              {isAr ? 'تأكيد كلمة المرور' : 'Confirm password'}
              <input type="password" required minLength={12} maxLength={128} autoComplete="new-password" value={confirmation} onChange={e => setConfirmation(e.target.value)} className="mt-2 w-full rounded-lg border border-cyan-950 bg-[#051724] px-3 py-3 text-sm text-white outline-none focus:border-[#D4AF37]" />
            </label>
            {failed && <p role="alert" className="text-xs text-red-300">{isAr ? 'تعذر تغيير كلمة المرور. قد يكون الرابط منتهيًا أو مستخدمًا؛ اطلب رابطًا جديدًا.' : 'Could not change the password. The link may have expired or been used; request a new link.'}</p>}
            {confirmation && password !== confirmation && <p className="text-xs text-red-300">{isAr ? 'كلمتا المرور غير متطابقتين.' : 'Passwords do not match.'}</p>}
            <p className="text-xs text-slate-400">{isAr ? 'استخدم 12 حرفاً على الأقل.' : 'Use at least 12 characters.'}</p>
            <button disabled={submitting || password.length < 12 || password !== confirmation} type="submit" className="w-full rounded-lg bg-gradient-to-r from-[#D4AF37] to-[#F3E5AB] px-4 py-3 text-sm font-bold text-slate-950 disabled:cursor-not-allowed disabled:opacity-50">{submitting ? (isAr ? 'جارٍ التحقق...' : 'Verifying...') : (isAr ? 'تغيير كلمة المرور' : 'Change password')}</button>
          </form>
        )}
      </section>
    </main>
  );
};
