import React, { useEffect, useState } from 'react';
import { CheckCircle2, ShieldCheck, XCircle } from 'lucide-react';
import { createStudioApi } from '../services/studioApi.mjs';
import { useApp } from '../context/AppContext.tsx';

const api = createStudioApi();
type Props = { token: string };

export const VerifyEmailView: React.FC<Props> = ({ token }) => {
  const { language } = useApp();
  const isAr = language === 'ar';
  const [state, setState] = useState<'loading' | 'success' | 'error'>('loading');

  useEffect(() => {
    let active = true;
    api.verifyEmail(token)
      .then(() => { if (active) setState('success'); })
      .catch(() => { if (active) setState('error'); });
    return () => { active = false; };
  }, [token]);

  return (
    <main dir={isAr ? 'rtl' : 'ltr'} className="min-h-screen bg-[#03131D] text-slate-100 flex items-center justify-center p-4">
      <section className="w-full max-w-md rounded-2xl border border-[#D4AF37]/30 bg-[#082030] p-7 text-center shadow-2xl">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#D4AF37]/30 bg-[#D4AF37]/10 text-[#D4AF37]">
          {state === 'success' ? <CheckCircle2 className="h-7 w-7" /> : state === 'error' ? <XCircle className="h-7 w-7" /> : <ShieldCheck className="h-7 w-7" />}
        </div>
        <h1 className="text-xl font-bold">{isAr ? 'التحقق من البريد الإلكتروني' : 'Verify your email'}</h1>
        <p role={state === 'error' ? 'alert' : 'status'} className="mt-4 text-sm leading-7 text-slate-300">
          {state === 'loading'
            ? (isAr ? 'جارٍ التحقق من الرابط...' : 'Checking your verification link...')
            : state === 'success'
              ? (isAr ? 'تم تأكيد بريدك الإلكتروني وتفعيل الحساب. يمكنك الآن تسجيل الدخول.' : 'Your email is verified and your account is active. You can now sign in.')
              : (isAr ? 'الرابط غير صالح أو منتهي الصلاحية أو سبق استخدامه. اطلب رسالة تحقق جديدة.' : 'This link is invalid, expired, or already used. Request a new verification email.')}
        </p>
        {state === 'success' && (
          <a href="/login" className="mt-6 inline-flex w-full justify-center rounded-lg bg-gradient-to-r from-[#D4AF37] to-[#F3E5AB] px-4 py-3 text-sm font-bold text-slate-950">
            {isAr ? 'الانتقال لتسجيل الدخول' : 'Continue to sign in'}
          </a>
        )}
      </section>
    </main>
  );
};
