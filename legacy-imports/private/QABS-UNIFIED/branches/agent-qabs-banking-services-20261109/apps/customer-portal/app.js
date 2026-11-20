const state = { language: 'ar', workspace: null };
const copy = {
  ar: { eyebrow: 'بوابة العميل', title: 'ابدأ رحلة متجرك', subtitle: 'سجّل الدخول أو أنشئ حسابًا تجريبيًا في بيئة staging.', loginTab: 'تسجيل الدخول', registerTab: 'إنشاء حساب', email: 'البريد الإلكتروني', password: 'كلمة المرور', tenantName: 'اسم النشاط', storeName: 'اسم المتجر', loginAction: 'دخول', registerAction: 'إنشاء الحساب', workspaceEyebrow: 'مساحة العمل', logout: 'خروج', stores: 'المتاجر', orders: 'الطلبات', createOrder: 'إنشاء طلب تجريبي', store: 'المتجر', productId: 'معرّف المنتج', quantity: 'الكمية', create: 'إنشاء', empty: 'لا توجد بيانات بعد.', success: 'تمت العملية.', loading: 'جارٍ التحميل...' },
  en: { eyebrow: 'Customer portal', title: 'Start your store journey', subtitle: 'Sign in or create a synthetic account in staging.', loginTab: 'Sign in', registerTab: 'Create account', email: 'Email', password: 'Password', tenantName: 'Business name', storeName: 'Store name', loginAction: 'Sign in', registerAction: 'Create account', workspaceEyebrow: 'Workspace', logout: 'Sign out', stores: 'Stores', orders: 'Orders', createOrder: 'Create synthetic order', store: 'Store', productId: 'Product ID', quantity: 'Quantity', create: 'Create', empty: 'No data yet.', success: 'Operation completed.', loading: 'Loading...' },
};

const $ = (selector) => document.querySelector(selector);
const t = (key) => copy[state.language][key] || key;

function setStatus(selector, message, error = false) {
  const element = $(selector);
  element.textContent = message || '';
  element.classList.toggle('error', error);
}

function applyLanguage() {
  document.documentElement.lang = state.language;
  document.documentElement.dir = state.language === 'ar' ? 'rtl' : 'ltr';
  document.querySelectorAll('[data-i18n]').forEach((node) => { node.textContent = t(node.dataset.i18n); });
  $('#language-toggle').textContent = state.language === 'ar' ? 'English' : 'العربية';
}

async function api(path, options = {}) {
  const response = await fetch(path, { credentials: 'include', headers: { 'content-type': 'application/json', ...(options.headers || {}) }, ...options });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || `HTTP_${response.status}`);
  return body;
}

function formData(form) {
  return Object.fromEntries(new FormData(form).entries());
}

function showWorkspace() {
  $('#auth-view').classList.add('hidden');
  $('#workspace-view').classList.remove('hidden');
}

function showAuth() {
  $('#workspace-view').classList.add('hidden');
  $('#auth-view').classList.remove('hidden');
}

function renderWorkspace(data) {
  state.workspace = data;
  $('#workspace-title').textContent = data.tenant?.name || data.user?.email || 'QABS';
  const stores = data.stores || [];
  const orders = data.orders || [];
  $('#stores-list').innerHTML = stores.length ? stores.map((store) => `<div class="row"><strong>${escapeHtml(store.name)}</strong><span>${escapeHtml(store.status)}</span></div>`).join('') : `<p class="muted">${t('empty')}</p>`;
  $('#orders-list').innerHTML = orders.length ? orders.map((order) => `<div class="row"><strong>${escapeHtml(order.id.slice(0, 8))}</strong><span>${escapeHtml(order.status)}</span></div>`).join('') : `<p class="muted">${t('empty')}</p>`;
  $('#store-select').innerHTML = stores.map((store) => `<option value="${escapeHtml(store.id)}">${escapeHtml(store.name)}</option>`).join('');
}

function escapeHtml(value) {
  return String(value).replace(/[&<>'"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[character]));
}

async function loadWorkspace() {
  const data = await api('/api/workspace', { method: 'GET', headers: {} });
  renderWorkspace(data);
  showWorkspace();
}

for (const tab of document.querySelectorAll('[data-tab]')) {
  tab.addEventListener('click', () => {
    document.querySelectorAll('[data-tab]').forEach((item) => item.classList.toggle('active', item === tab));
    document.querySelectorAll('[data-form]').forEach((form) => form.classList.toggle('hidden', form.dataset.form !== tab.dataset.tab));
    setStatus('#auth-status', '');
  });
}

$('#language-toggle').addEventListener('click', () => { state.language = state.language === 'ar' ? 'en' : 'ar'; applyLanguage(); if (state.workspace) renderWorkspace(state.workspace); });

$('#login-form').addEventListener('submit', async (event) => {
  event.preventDefault(); setStatus('#auth-status', t('loading'));
  try { await api('/api/auth/login', { method: 'POST', body: JSON.stringify(formData(event.currentTarget)) }); await loadWorkspace(); }
  catch (error) { setStatus('#auth-status', error.message, true); }
});

$('#register-form').addEventListener('submit', async (event) => {
  event.preventDefault(); setStatus('#auth-status', t('loading'));
  try { await api('/api/auth/register', { method: 'POST', body: JSON.stringify(formData(event.currentTarget)) }); await loadWorkspace(); }
  catch (error) { setStatus('#auth-status', error.message, true); }
});

$('#order-form').addEventListener('submit', async (event) => {
  event.preventDefault(); setStatus('#workspace-status', t('loading'));
  const data = formData(event.currentTarget);
  try {
    await api('/api/orders', { method: 'POST', body: JSON.stringify({ tenantId: state.workspace.tenant.id, storeId: data.storeId, items: [{ productId: data.productId, quantity: Number(data.quantity) }] }) });
    setStatus('#workspace-status', t('success')); await loadWorkspace();
  } catch (error) { setStatus('#workspace-status', error.message, true); }
});

$('#logout-button').addEventListener('click', async () => {
  try { await api('/api/auth/logout', { method: 'POST' }); }
  finally { state.workspace = null; showAuth(); }
});

applyLanguage();
loadWorkspace().catch(() => showAuth());
