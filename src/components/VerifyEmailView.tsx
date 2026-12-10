import React, { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { createStudioApi } from '../services/studioApi.mjs';
import { validAuthToken } from '../services/authLinks.mjs';

const api = createStudioApi();
type Props = { token: string; onBackToLogin: () => void };
type ViewState = 'ready' | 'submitting' | 'sent' | 'delivery_failed' | 'error';

export const VerifyEmailView: React.FC<Props> = ({ token, onBackToLogin }) => {
  const { language } = useApp();
  const isAr = language === 'ar';
  const [state, setState] = useState<ViewState>('ready');
  const valid = validAuthToken(token);
  const verify = async () => {
    if (!valid || state !== 'ready') return;
    setState('submitting');
    try {
      const result = await api.verifyEmail(token);
      if (result?.ok !== true || typeof result.passwordSetupEmailSent !== 'boolean') throw new Error('verification_unconfirmed');
      // Keep the token out of subsequent navigation and browser history after use.
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
      setState(result.passwordSetupEmailSent ? 'sent' : 'delivery_failed');
    } catch {
      setState('error');
    }
  };
  return (
    <main dir={isAr ? 'rtl' : 'ltr'} className="min-h-screen bg-[#03131D] text-slate-100 flex items-center justify-center p-4">
      <section className="w-full max-w-md rounded-2xl border border-[#D4AF37]/30 bg-[#082030] p-7 shadow-2xl space-y-4">
        <div className="flex items-center gap-3"><ShieldCheck className="h-6 w-6 text-[#D4AF37]" /><h1 className="text-lg font-bold">{isAr ? 'تأكيد البريد الإلكتروني' : 'Verify your email'}</h1></div>
        {!valid ? <p role="alert" className="text-sm text-red-200">{isAr ? 'رابط التحقق غير صالح. ارجع للتسجيل واطلب رابطًا جديدًا.' : 'This verification link is invalid. Return to registration to request another.'}</p> : null}
        {valid && (state === 'ready' || state === 'submitting') ? <>
          <p className="text-sm text-slate-300">{isAr ? 'أكد بريدك، ثم تحقق من رسالة منفصلة لتعيين كلمة المرور النهائية.' : 'Confirm your email, then check for a separate email to set your final password.'}</p>
          <button type="button" onClick={verify} disabled={state === 'submitting'} className="w-full rounded-lg bg-[#D4AF37] px-4 py-3 text-sm font-bold text-slate-950 disabled:opacity-50">{state === 'submitting' ? (isAr ? 'جارٍ التحقق...' : 'Verifying...') : (isAr ? 'تأكيد البريد' : 'Verify email')}</button>
        </> : null}
        {state === 'sent' ? <p role="status" className="text-sm text-emerald-300">{isAr ? 'تم تأكيد البريد وإرسال رابط منفصل لتعيين كلمة المرور. تحقق من بريدك الوارد والرسائل غير المرغوب فيها.' : 'Email verified. A separate password setup link was sent; check your inbox and spam folder.'}</p> : null}
        {state === 'delivery_failed' ? <p role="alert" className="text-sm text-amber-200">{isAr ? 'تم تأكيد البريد، لكن تعذر إرسال رابط كلمة المرور. اطلب رابطًا جديدًا من خيار الاستعادة عند عودة خدمة البريد.' : 'Email verified, but the password setup email could not be sent. Request a recovery link when email service is available.'}</p> : null}
        {state === 'error' ? <p role="alert" className="text-sm text-red-200">{isAr ? 'تعذر تأكيد البريد. قد يكون الرابط منتهيًا أو مستخدمًا؛ اطلب رابطًا جديدًا.' : 'Email could not be verified. The link may have expired or been used; request a new one.'}</p> : null}
        <button type="button" onClick={onBackToLogin} className="w-full rounded-lg border border-[#D4AF37]/50 px-4 py-3 text-sm font-semibold">{isAr ? 'العودة لتسجيل الدخول' : 'Return to sign in'}</button>
      </section>
    </main>
  );
};
