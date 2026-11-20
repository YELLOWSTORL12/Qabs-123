(() => {
  "use strict";
  if(window.__QabsSecureFormsLoaded)return;window.__QabsSecureFormsLoaded=true;
  const ENDPOINT = "https://qabs-forms.qabs1store.workers.dev/api/requests";
  const SITEKEY = "0x4AAAAAAFTkFI2JfY58y99G";
  const isArabic = () => document.documentElement.lang.startsWith("ar");
  const text = (ar, en) => isArabic() ? ar : en;
  const states = new WeakMap();
  const candidate = f => f instanceof HTMLFormElement &&
    f.querySelector('input[name="form_type"][value="contact"]') &&
    f.querySelector('[name="contact[email]"]') &&
    f.querySelector('[name="contact[body]"]');
  function status(form, message, error = false) {
    const s = states.get(form);
    if (!s) return;
    for (const old of form.querySelectorAll('[role="status"]')) {
      if (old !== s.feedback) old.hidden = true;
    }
    s.feedback.textContent = message;
    s.feedback.style.color = error ? "#a52828" : "#034759";
  }
  function render(form) {
    const s = states.get(form);
    if (!s || s.widget !== undefined || !window.turnstile) return;
    s.widget = window.turnstile.render(s.host, {
      sitekey: SITEKEY,
      size: "flexible",
      callback: token => { s.token = token; },
      "expired-callback": () => { s.token = ""; },
      "error-callback": () => {
        s.token = "";
        status(form, text("تعذر تحميل التحقق الأمني. حدّث الصفحة أو حاول لاحقًا.",
          "Security verification could not load. Refresh or try later."), true);
      },
    });
  }
  function prepare() {
    for (const form of document.forms) {
      if (!candidate(form) || states.has(form)) continue;
      if (!form.querySelector('[name="contact[name]"]')) {
        const label = document.createElement("label");
        label.style.cssText = "display:block;width:100%;margin:12px 0";
        label.textContent = text("الاسم الكامل *", "Full name *");
        const input = document.createElement("input");
        input.name = "contact[name]"; input.type = "text"; input.required = true;
        input.minLength = 2; input.maxLength = 120; input.autocomplete = "name";
        input.style.cssText = "display:block;width:100%;box-sizing:border-box;margin-top:6px";
        label.append(input); form.prepend(label);
      }
      if (!form.querySelector('[name="contact[consent]"], [name="contact[الموافقة]"]')) {
        const label = document.createElement("label");
        label.style.cssText = "display:block;width:100%;margin:12px 0";
        const input = document.createElement("input");
        input.name = "contact[consent]"; input.type = "checkbox"; input.required = true;
        const span = document.createElement("span");
        span.textContent = text(" أوافق على استخدام بياناتي لمراجعة الطلب والتواصل بشأنه. ",
          " I agree to the use of my details to review this request and contact me. ");
        const link = document.createElement("a");
        link.href = "/policies/privacy-policy"; link.textContent = text("سياسة الخصوصية", "Privacy policy");
        label.append(input, span, link);
        const submit = form.querySelector('button[type="submit"],input[type="submit"]');
        if (submit) submit.before(label); else form.append(label);
      }
      const host = document.createElement("div");
      host.style.cssText = "width:100%;max-width:100%;margin:16px 0;min-height:65px";
      host.setAttribute("aria-label", text("التحقق الأمني", "Security verification"));
      const honey = document.createElement("input");
      honey.name = "qabs_honey";
      honey.type = "text";
      honey.tabIndex = -1;
      honey.autocomplete = "off";
      honey.setAttribute("aria-hidden", "true");
      honey.style.cssText = "position:absolute;width:1px;height:1px;opacity:0;pointer-events:none";
      const feedback = document.createElement("p");
      feedback.setAttribute("role", "status");
      feedback.setAttribute("aria-live", "polite");
      feedback.style.cssText = "white-space:pre-wrap;overflow-wrap:anywhere;margin:12px 0";
      form.append(host, honey, feedback);
      states.set(form, {host, honey, feedback, token: "", widget: undefined, pending: false});
      form.dataset.qabsFormsEndpoint = ENDPOINT;
      render(form);
    }
    if (!document.querySelector('script[data-qabs-turnstile]')) {
      const script = document.createElement("script");
      script.dataset.qabsTurnstile = "true";
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      script.onload = () => { for (const f of document.forms) if (candidate(f)) render(f); };
      script.onerror = () => {
        for (const f of document.forms) if (candidate(f))
          status(f, text("تعذر تحميل التحقق الأمني. لم يُرسل الطلب.",
            "Security verification could not load. Your request has not been sent."), true);
      };
      document.head.append(script);
    }
  }
  const messages = {
    verification_required: ["أكمل التحقق الأمني أولًا.", "Complete security verification first."],
    verification_failed: ["لم ينجح التحقق الأمني؛ حاول مجددًا.", "Security verification failed; try again."],
    validation_failed: ["راجع الحقول والموافقة. الاسم حرفان على الأقل والتفاصيل ثلاثة أحرف على الأقل.",
      "Check your fields and consent. Name requires 2 characters and details require 3."],
    rate_limited: ["وصلت إلى حد الإرسال. احتفظ بطلبك وحاول لاحقًا.", "Submission limit reached. Keep your details and try later."],
    storage_or_verification_unavailable: ["تعذر تأكيد حفظ الطلب. احتفظ بالبيانات وحاول لاحقًا.",
      "Request storage could not be confirmed. Keep your details and try later."],
    protection_not_configured: ["الخدمة غير جاهزة مؤقتًا؛ لم يُرسل الطلب.", "Service temporarily unavailable; your request has not been sent."],
    origin_not_allowed: ["عنوان الصفحة غير مسموح له بالإرسال.", "This page address is not allowed to submit."],
  };
  // Install before platform contact handlers. These forms use our own verified backend
  // and Turnstile; checkout, login and newsletter forms remain untouched.
  window.addEventListener("submit", async event => {
    const form = event.target;
    if (!candidate(form)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (!states.has(form)) prepare();
    const s = states.get(form);
    if (!s || s.pending) return;
    if (!form.reportValidity()) return;
    const fd = new FormData(form), get = n => String(fd.get("contact[" + n + "]") || "").trim();
    const consent = form.querySelector('[name="contact[consent]"], [name="contact[الموافقة]"]');
    if (!consent?.checked) {
      status(form, text("وافق على استخدام بياناتك لمراجعة الطلب والتواصل بشأنه.",
        "Consent is required to review your request and contact you."), true);
      return;
    }
    if (!s.token) {
      status(form, text(...messages.verification_required), true);
      if (s.widget !== undefined && window.turnstile) window.turnstile.reset(s.widget);
      s.host.scrollIntoView({block: "center", behavior: "smooth"});
      return;
    }
    const excluded = new Set(["name", "email", "phone", "body", "consent", "الموافقة"]);
    const extras = [];
    for (const [key, val] of fd) {
      const match = /^contact\[([^\]]+)\]$/.exec(key);
      if (match && !excluded.has(match[1]) && String(val).trim())
        extras.push(match[1] + ": " + String(val).trim());
    }
    const payload = {
      name: get("name"), email: get("email"), phone: get("phone"),
      type: (get("service") || get("request_type") || get("الخدمة المطلوبة") || get("نوع الطلب") || "general").slice(0, 80),
      message: [get("body"), ...extras].join("\n"), consent: true,
      website: s.honey.value,
    };
    if (payload.message.length > 5000) {
      status(form, text("تفاصيل الطلب طويلة جدًا؛ اختصرها إلى أقل من 5000 حرف.",
        "Request details exceed 5000 characters. Please shorten them."), true);
      return;
    }
    const fingerprint = JSON.stringify(payload);
    if (s.fingerprint !== fingerprint) {
      s.key = crypto.randomUUID();
      s.fingerprint = fingerprint;
    }
    payload.turnstileToken = s.token;
    s.pending = true;
    const button = event.submitter || form.querySelector('[type="submit"]');
    if (button) button.disabled = true;
    status(form, text("جارٍ حفظ الطلب… لا تغلق الصفحة.", "Saving your request… Please keep this page open."));
    try {
      const response = await fetch(ENDPOINT, {
        method: "POST", mode: "cors", credentials: "omit",
        headers: {"Content-Type": "application/json", "Idempotency-Key": s.key},
        body: JSON.stringify(payload), signal: AbortSignal.timeout(25000),
      });
      const result = await response.json();
      if (!response.ok || !result.ok || !/^QABS-[A-F0-9]+$/.test(result.requestId || ""))
        throw Object.assign(new Error("request_failed"), {code: result.error});
      s.saved = true;
      form.dataset.qabsRequestId = result.requestId;
      status(form, text("تم حفظ طلبك. رقم الطلب: ", "Your request has been saved. Reference: ") + result.requestId +
        "\n" + text("احتفظ بالرقم للمتابعة. هذا التأكيد لا يعني بدء التنفيذ أو دفع رسوم.",
          "Keep this reference. This confirmation does not start fulfillment or charge any fees."));
      if (button) button.textContent = text("تم حفظ الطلب", "Request saved");
    } catch (error) {
      const msg = messages[error.code];
      status(form, msg ? text(...msg) :
        text("لم نتلق تأكيدًا. احتفظ بالبيانات؛ يمكنك المحاولة مجددًا، وسيمنع رقم المحاولة تكرار الطلب نفسه.",
          "No confirmation received. Keep your details and retry; the attempt ID protects against duplicate requests."), true);
      s.token = "";
      if (s.widget !== undefined && window.turnstile) window.turnstile.reset(s.widget);
    } finally {
      s.pending = false;
      if (button && !s.saved) button.disabled = false;
    }
  }, true);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", prepare);
  else prepare();
  document.addEventListener("shopify:section:load", prepare);
})();