import React, { useEffect, useMemo, useState } from "react";
import { CheckCircle2, AlertTriangle, LoaderCircle, LockKeyhole, MailCheck } from "lucide-react";
import { workerAuthClient } from "../core/auth/workerAuthClient.ts";

const enabled = import.meta.env.VITE_QABS_WORKER_AUTH_ENABLED === "true";

export const AuthActionPage: React.FC = () => {
  const isVerify = window.location.pathname === "/verify-email";
  const token = useMemo(() => new URLSearchParams(window.location.search).get("token") ?? "", []);
  const isAr = (localStorage.getItem("qabs_lang") ?? "ar") === "ar";
  const [status,setStatus] = useState<"loading"|"success"|"error"|"disabled">(
    isVerify ? "loading" : (enabled ? "loading" : "disabled")
  );
  const [message,setMessage] = useState("");
  const [password,setPassword] = useState("");
  const [confirmPassword,setConfirmPassword] = useState("");
  const [busy,setBusy] = useState(false);

  useEffect(() => {
    if (!isVerify) {
      setStatus(enabled ? "error" : "disabled");
      return;
    }
    if (!enabled) {
      setStatus("disabled");
      return;
    }
    if (!token) {
      setStatus("error");
      setMessage(isAr ? "رابط التأكيد غير مكتمل." : "The verification link is incomplete.");
      return;
    }
    let active = true;
    workerAuthClient.verifyEmail(token).then(result => {
      if (!active) return;
      setStatus(result.ok ? "success" : "error");
      setMessage(result.ok
        ? (isAr ? "تم تأكيد بريدك وتفعيل الحساب. يمكنك تسجيل الدخول الآن." : "Your email is verified. You can now sign in.")
        : (isAr ? "الرابط غير صالح أو انتهت صلاحيته." : "This link is invalid or has expired."));
    }).catch(() => {
      if (!active) return;
      setStatus("error");
      setMessage(isAr ? "تعذر الاتصال بخدمة التحقق." : "Unable to reach the verification service.");
    });
    return () => { active = false; };
  }, [isVerify,token,isAr]);

  const submitReset = async (event: React.FormEvent) => {
    event.preventDefault();
    if (password.length < 12 || password !== confirmPassword || !token) {
      setStatus("error");
      setMessage(isAr ? "تحقق من كلمة المرور وتطابقها، ويجب ألا تقل عن 12 حرفاً." : "Use at least 12 characters and make sure both passwords match.");
      return;
    }
    setBusy(true);
    try {
      const result = await workerAuthClient.resetPassword(token,password);
      setStatus(result.ok ? "success" : "error");
      setMessage(result.ok
        ? (isAr ? "تم تغيير كلمة المرور وإبطال الجلسات السابقة. يمكنك تسجيل الدخول." : "Password changed and previous sessions revoked. You can sign in.")
        : (isAr ? "رابط الاستعادة غير صالح أو منتهي الصلاحية." : "The reset link is invalid or has expired."));
    } catch {
      setStatus("error");
      setMessage(isAr ? "تعذر الاتصال بخدمة الاستعادة." : "Unable to reach the password reset service.");
    } finally {
      setBusy(false);
    }
  };

  const title = isVerify
    ? (isAr ? "تأكيد البريد الإلكتروني" : "Verify your email")
    : (isAr ? "إعادة تعيين كلمة المرور" : "Reset your password");

  return (
    <main dir={isAr ? "rtl" : "ltr"} className="min-h-screen bg-[#061725] text-white flex items-center justify-center p-4">
      <section className="w-full max-w-md rounded-3xl border border-[#D4AF37]/30 bg-[#0B2233] p-7 shadow-2xl space-y-6">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#D4AF37]/10 text-[#D4AF37]">
          {isVerify ? <MailCheck className="h-7 w-7" /> : <LockKeyhole className="h-7 w-7" />}
        </div>
        <div className="text-center space-y-2">
          <h1 className="text-xl font-black">{title}</h1>
          <p className="text-sm leading-7 text-slate-300">
            {isAr ? "قبس الرقمية — حسابك وخدماتك في مكان واحد." : "QABS Digital — your account and services in one place."}
          </p>
        </div>

        {!enabled && (
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-100 flex gap-2">
            <AlertTriangle className="h-5 w-5 shrink-0" />
            <span>{isAr ? "خدمة المصادقة الجديدة لم تُفعّل على هذه البيئة بعد." : "The new authentication service is not enabled in this environment yet."}</span>
          </div>
        )}

        {!isVerify && enabled && status !== "success" && (
          <form onSubmit={submitReset} className="space-y-4">
            <input required minLength={12} type="password" autoComplete="new-password" value={password}
              onChange={e=>setPassword(e.target.value)} placeholder={isAr ? "كلمة المرور الجديدة (12 حرفاً على الأقل)" : "New password (12+ characters)"}
              className="w-full rounded-xl border border-slate-700 bg-[#061725] px-4 py-3 text-sm outline-none focus:border-[#D4AF37]" />
            <input required minLength={12} type="password" autoComplete="new-password" value={confirmPassword}
              onChange={e=>setConfirmPassword(e.target.value)} placeholder={isAr ? "تأكيد كلمة المرور" : "Confirm password"}
              className="w-full rounded-xl border border-slate-700 bg-[#061725] px-4 py-3 text-sm outline-none focus:border-[#D4AF37]" />
            <button disabled={busy || !token} className="w-full rounded-xl bg-[#D4AF37] py-3 font-bold text-[#061725] disabled:opacity-50">
              {busy ? (isAr ? "جارٍ الحفظ..." : "Saving...") : (isAr ? "حفظ كلمة المرور" : "Save password")}
            </button>
          </form>
        )}

        {status === "loading" && enabled && (
          <div className="flex items-center justify-center gap-2 text-sm text-slate-300">
            <LoaderCircle className="h-5 w-5 animate-spin" />
            {isAr ? "جارٍ التحقق..." : "Verifying..."}
          </div>
        )}
        {message && (
          <div className={`rounded-xl border p-4 text-sm leading-7 flex gap-2 ${status === "success" ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-100" : "border-red-500/40 bg-red-500/10 text-red-100"}`}>
            {status === "success" ? <CheckCircle2 className="h-5 w-5 shrink-0" /> : <AlertTriangle className="h-5 w-5 shrink-0" />}
            <span>{message}</span>
          </div>
        )}
        <a href="/" className="block text-center text-sm font-semibold text-[#D4AF37] hover:underline">
          {isAr ? "العودة إلى قبس" : "Return to QABS"}
        </a>
      </section>
    </main>
  );
};
