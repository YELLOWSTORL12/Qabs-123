import React, { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, MailWarning } from 'lucide-react';
import { createStudioApi } from '../services/studioApi.mjs';

const api = createStudioApi();
export const EmailVerificationView: React.FC<{ token: string; onBackToLogin: () => void }> = ({ token, onBackToLogin }) => {
  const [state, setState] = useState<'loading' | 'success' | 'error'>('loading');
  const [message, setMessage] = useState('');
  useEffect(() => {
    let active = true;
    api.verifyEmail(token).then(() => { if (active) setState('success'); }).catch(error => { if (active) { setState('error'); setMessage(error instanceof Error ? error.message : 'email_verification_failed'); } });
    return () => { active = false; };
  }, [token]);
  return <div dir="rtl" className="mx-auto flex min-h-[60vh] max-w-lg items-center justify-center px-4 py-12">
    <section className="w-full rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
      {state === 'loading' && <><Loader2 className="mx-auto mb-4 animate-spin text-[#004457]" size={42} /><h1 className="text-xl font-black text-[#004457]">جارٍ تأكيد بريدك</h1><p className="mt-2 text-sm text-slate-500">نحدّث حساب قبس الآن.</p></>}
      {state === 'success' && <><CheckCircle2 className="mx-auto mb-4 text-emerald-600" size={46} /><h1 className="text-xl font-black text-[#004457]">تم تأكيد البريد</h1><p className="mt-2 text-sm text-slate-500">يمكنك الآن تسجيل الدخول إلى حسابك.</p><button onClick={onBackToLogin} className="mt-6 rounded-xl bg-[#004457] px-5 py-3 text-sm font-bold text-white">العودة لتسجيل الدخول</button></>}
      {state === 'error' && <><MailWarning className="mx-auto mb-4 text-amber-600" size={46} /><h1 className="text-xl font-black text-[#004457]">تعذر تأكيد البريد</h1><p className="mt-2 text-sm text-rose-700">{message}</p><button onClick={onBackToLogin} className="mt-6 rounded-xl border border-slate-300 px-5 py-3 text-sm font-bold text-[#004457]">العودة</button></>}
    </section>
  </div>;
};
