const state = { language: 'ar', workspace: null };
const copy = {
  ar: { eyebrow: 'بوابة العميل', title: 'ابدأ رحلة متجرك', subtitle: 'سجّل الدخول أو أنشئ حسابًا تجريبيًا في بيئة staging.', loginTab: 'تسجيل الدخول', registerTab: 'إنشاء حساب', email: 'البريد الإلكتروني', password: 'كلمة المرور', tenantName: 'اسم النشاط', storeName: 'اسم المتجر', loginAction: 'دخول', registerAction: 'إنشاء الحساب', workspaceEyebrow: 'مساحة العمل', logout: 'خروج', stores: 'المتاجر', orders: 'الطلبات', orderSubmit: 'إرسال للتنفيذ', orderCancel: 'إلغاء', createOrder: 'إنشاء طلب تجريبي', store: 'المتجر', productId: 'معرّف المنتج', quantity: 'الكمية', create: 'إنشاء', empty: 'لا توجد بيانات بعد.', success: 'تمت العملية.', loading: 'جارٍ التحميل...', bankingTitle: 'طرق الدفع والتحصيل', bankingNote: 'أضف بيانات غير سرية فقط. لا تحفظ مفاتيح الدفع أو أرقام البطاقات هنا.', bankingKind: 'النوع', bankTransfer: 'تحويل بنكي', provider: 'مزود دفع', providerName: 'المزود', methodLabel: 'الوصف', last4: 'آخر أربعة أرقام (اختياري)', addMethod: 'إضافة طريقة', createStore: 'إنشاء متجر مسودة', createStoreAction: 'حفظ المتجر', submitReview: 'إرسال للمراجعة', productsTitle: 'المنتجات والكتالوج', productTitle: 'اسم المنتج', sku: 'SKU', price: 'السعر بالسنت', stock: 'المخزون', addProduct: 'إضافة منتج', customersTitle: 'العملاء', cartTitle: 'السلة', cartProduct: 'المنتج', addToCart: 'إضافة إلى السلة', removeFromCart: 'إزالة', cartQuantity: 'كمية السلة', customer: 'العميل', noCustomer: 'بدون عميل', customerName: 'اسم العميل', customerEmail: 'البريد الإلكتروني', customerPhone: 'الهاتف (اختياري)', addCustomer: 'إضافة عميل' },
  en: { eyebrow: 'Customer portal', title: 'Start your store journey', subtitle: 'Sign in or create a synthetic account in staging.', loginTab: 'Sign in', registerTab: 'Create account', email: 'Email', password: 'Password', tenantName: 'Business name', storeName: 'Store name', loginAction: 'Sign in', registerAction: 'Create account', workspaceEyebrow: 'Workspace', logout: 'Sign out', stores: 'Stores', orders: 'Orders', orderSubmit: 'Submit', orderCancel: 'Cancel', createOrder: 'Create synthetic order', store: 'Store', productId: 'Product ID', quantity: 'Quantity', create: 'Create', empty: 'No data yet.', success: 'Operation completed.', loading: 'Loading...', bankingTitle: 'Payment and collection methods', bankingNote: 'Add non-secret details only. Never store payment keys or full card numbers here.', bankingKind: 'Type', bankTransfer: 'Bank transfer', provider: 'Payment provider', providerName: 'Provider', methodLabel: 'Label', last4: 'Last four digits (optional)', addMethod: 'Add method', createStore: 'Create store draft', createStoreAction: 'Save store', submitReview: 'Submit for review', productsTitle: 'Products and catalog', productTitle: 'Product name', sku: 'SKU', price: 'Price in cents', stock: 'Stock', addProduct: 'Add product', customersTitle: 'Customers', cartTitle: 'Cart', cartProduct: 'Product', addToCart: 'Add to cart', removeFromCart: 'Remove', cartQuantity: 'Cart quantity', customer: 'Customer', noCustomer: 'No customer', customerName: 'Customer name', customerEmail: 'Email', customerPhone: 'Phone (optional)', addCustomer: 'Add customer' },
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
  $('#stores-list').innerHTML = stores.length ? stores.map((store) => `<div class="row store-row"><div><strong>${escapeHtml(store.name)}</strong><span>${escapeHtml(store.status)}</span></div>${store.status === 'draft' ? `<button class="ghost store-review" type="button" data-store-review="${escapeHtml(store.id)}">${t('submitReview')}</button>` : ''}</div>`).join('') : `<p class="muted">${t('empty')}</p>`;
  $('#orders-list').innerHTML = orders.length ? orders.map((order) => {
    const action = order.status === 'draft' ? `<button class="ghost" type="button" data-order-action="pending" data-order-id="${escapeHtml(order.id)}">${t('orderSubmit')}</button>` : order.status === 'pending' ? `<button class="ghost" type="button" data-order-action="cancelled" data-order-id="${escapeHtml(order.id)}">${t('orderCancel')}</button>` : '';
    return `<div class="row"><strong>${escapeHtml(order.id.slice(0, 8))}</strong><span>${escapeHtml(order.status)}</span>${action}</div>`;
  }).join('') : `<p class="muted">${t('empty')}</p>`;
  $('#store-select').innerHTML = stores.map((store) => `<option value="${escapeHtml(store.id)}">${escapeHtml(store.name)}</option>`).join('');
  $('#product-store-select').innerHTML = stores.map((store) => `<option value="${escapeHtml(store.id)}">${escapeHtml(store.name)}</option>`).join('');
  $('#cart-store-select').innerHTML = stores.map((store) => `<option value="${escapeHtml(store.id)}">${escapeHtml(store.name)}</option>`).join('');
}


function escapeHtml(value) {
  return String(value).replace(/[&<>'"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[character]));
}

async function loadWorkspace() {
  const data = await api('/api/workspace', { method: 'GET', headers: {} });
  renderWorkspace(data);
  showWorkspace();
  await loadBanking();
  await loadProducts(data.stores?.[0]?.id);
  await loadCustomers();
  await loadCart(data.stores?.[0]?.id);
}


function renderCustomers(customers) {
  const list = $('#customers-list');
  list.innerHTML = customers.length ? customers.map((customer) => `<div class="row"><div><strong>${escapeHtml(customer.name)}</strong><span>${escapeHtml(customer.email)}${customer.phone ? ` · ${escapeHtml(customer.phone)}` : ''}</span></div><span>${escapeHtml(customer.status)}</span></div>`).join('') : `<p class="muted">${t('empty')}</p>`;
  $('#order-customer-select').innerHTML = `<option value="">${t('noCustomer')}</option>` + customers.map((customer) => `<option value="${escapeHtml(customer.id)}">${escapeHtml(customer.name)} — ${escapeHtml(customer.email)}</option>`).join('');
}

async function loadCustomers() {
  try {
    const data = await api(`/api/customers?tenantId=${encodeURIComponent(state.workspace.tenant.id)}`, { method: 'GET', headers: {} });
    renderCustomers(data.customers || []);
  } catch (error) { setStatus('#customer-status', error.message, true); }
}

function renderProducts(products) {
  const list = $('#products-list');
  list.innerHTML = products.length ? products.map((product) => `<div class="row"><div><strong>${escapeHtml(product.title)}</strong><span>${escapeHtml(product.sku)} · ${escapeHtml(product.status)} · ${escapeHtml(String(product.stock))}</span></div><span>${escapeHtml(String(product.priceCents))}¢</span></div>`).join('') : `<p class="muted">${t('empty')}</p>`;
  $('#cart-product-select').innerHTML = products.filter((product) => product.status !== 'archived' && Number(product.stock) > 0).map((product) => `<option value="${escapeHtml(product.id)}">${escapeHtml(product.title)} · ${escapeHtml(String(product.stock))}</option>`).join('');
}

async function loadProducts(storeId) {
  if (!storeId) { renderProducts([]); return; }
  try {
    const data = await api(`/api/products?storeId=${encodeURIComponent(storeId)}`, { method: 'GET', headers: {} });
    renderProducts(data.products || []);
  } catch (error) { setStatus('#product-status', error.message, true); }
}


function renderCart(items) {
  const list = $('#cart-list');
  list.innerHTML = items.length ? items.map((item) => `<div class="row"><div><strong>${escapeHtml(item.title)}</strong><span>${escapeHtml(item.sku)} · ${escapeHtml(String(item.priceCents))}¢</span></div><label class="inline-field"><span class="sr-only">${t('cartQuantity')}</span><input type="number" min="1" max="${escapeHtml(String(item.stock))}" value="${escapeHtml(String(item.quantity))}" data-cart-quantity="${escapeHtml(item.id)}" /></label><button class="ghost" type="button" data-cart-remove="${escapeHtml(item.id)}">${t('removeFromCart')}</button></div>`).join('') : `<p class="muted">${t('empty')}</p>`;
}

async function loadCart(storeId) {
  if (!storeId) { renderCart([]); return; }
  try {
    const data = await api(`/api/cart?storeId=${encodeURIComponent(storeId)}`, { method: 'GET', headers: {} });
    renderCart(data.cart || []);
  } catch (error) { setStatus('#cart-status', error.message, true); }
}

function renderBanking(methods) {
  const list = $('#banking-list');
  list.innerHTML = methods.length ? methods.map((method) => `<div class="row"><strong>${escapeHtml(method.label)}</strong><span>${escapeHtml(method.provider)} · ${escapeHtml(method.status)}</span></div>`).join('') : `<p class="muted">${t('empty')}</p>`;
}

async function loadBanking() {
  try {
    const data = await api(`/api/banking/methods?tenantId=${encodeURIComponent(state.workspace.tenant.id)}`, { method: 'GET', headers: {} });
    renderBanking(data.methods || []);
  } catch (error) { setStatus('#banking-status', error.message, true); }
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
    await api('/api/orders', { method: 'POST', body: JSON.stringify({ tenantId: state.workspace.tenant.id, storeId: data.storeId, customerId: data.customerId || null, items: [{ productId: data.productId, quantity: Number(data.quantity) }] }) });
    setStatus('#workspace-status', t('success')); await loadWorkspace();
  } catch (error) { setStatus('#workspace-status', error.message, true); }
});

$('#logout-button').addEventListener('click', async () => {
  try { await api('/api/auth/logout', { method: 'POST' }); }
  finally { state.workspace = null; showAuth(); }
});

applyLanguage();
loadWorkspace().catch(() => showAuth());


$('#banking-form').addEventListener('submit', async (event) => {
  event.preventDefault(); setStatus('#banking-status', t('loading'));
  const data = formData(event.currentTarget);
  try {
    await api('/api/banking/methods', { method: 'POST', body: JSON.stringify({ tenantId: state.workspace.tenant.id, kind: data.kind, provider: data.provider, label: data.label, last4: data.last4 || null }) });
    event.currentTarget.reset(); setStatus('#banking-status', t('success')); await loadBanking();
  } catch (error) { setStatus('#banking-status', error.message, true); }
});


$('#store-form').addEventListener('submit', async (event) => {
  event.preventDefault(); setStatus('#store-status', t('loading'));
  const data = formData(event.currentTarget);
  try {
    await api('/api/stores', { method: 'POST', body: JSON.stringify({ tenantId: state.workspace.tenant.id, name: data.name }) });
    event.currentTarget.reset(); setStatus('#store-status', t('success')); await loadWorkspace();
  } catch (error) { setStatus('#store-status', error.message, true); }
});


$('#orders-list').addEventListener('click', async (event) => {
  const button = event.target.closest('[data-order-action]');
  if (!button) return;
  setStatus('#workspace-status', t('loading'));
  try {
    await api(`/api/orders/${encodeURIComponent(button.dataset.orderId)}`, { method: 'PATCH', body: JSON.stringify({ status: button.dataset.orderAction }) });
    setStatus('#workspace-status', t('success')); await loadWorkspace();
  } catch (error) { setStatus('#workspace-status', error.message, true); }
});

$('#stores-list').addEventListener('click', async (event) => {
  const button = event.target.closest('[data-store-review]');
  if (!button) return;
  setStatus('#store-status', t('loading'));
  try {
    await api(`/api/stores/${encodeURIComponent(button.dataset.storeReview)}`, { method: 'PATCH', body: JSON.stringify({ status: 'pending_review' }) });
    setStatus('#store-status', t('success')); await loadWorkspace();
  } catch (error) { setStatus('#store-status', error.message, true); }
});


$('#product-store-select').addEventListener('change', async (event) => { await loadProducts(event.currentTarget.value); });
$('#cart-store-select').addEventListener('change', async (event) => { await loadProducts(event.currentTarget.value); await loadCart(event.currentTarget.value); });

$('#product-form').addEventListener('submit', async (event) => {
  event.preventDefault(); setStatus('#product-status', t('loading'));
  const data = formData(event.currentTarget);
  try {
    await api('/api/products', { method: 'POST', body: JSON.stringify({ storeId: data.storeId, title: data.title, sku: data.sku, priceCents: Number(data.priceCents), stock: Number(data.stock) }) });
    event.currentTarget.reset(); setStatus('#product-status', t('success')); await loadProducts(data.storeId);
  } catch (error) { setStatus('#product-status', error.message, true); }
});


$('#customer-form').addEventListener('submit', async (event) => {
  event.preventDefault(); setStatus('#customer-status', t('loading'));
  const data = formData(event.currentTarget);
  try {
    await api('/api/customers', { method: 'POST', body: JSON.stringify({ tenantId: state.workspace.tenant.id, name: data.name, email: data.email, phone: data.phone || null }) });
    event.currentTarget.reset(); setStatus('#customer-status', t('success')); await loadCustomers();
  } catch (error) { setStatus('#customer-status', error.message, true); }
});


$('#cart-form').addEventListener('submit', async (event) => {
  event.preventDefault(); setStatus('#cart-status', t('loading'));
  const data = formData(event.currentTarget);
  try {
    await api('/api/cart/items', { method: 'POST', body: JSON.stringify({ storeId: data.storeId, productId: data.productId, quantity: Number(data.quantity) }) });
    setStatus('#cart-status', t('success')); await loadCart(data.storeId);
  } catch (error) { setStatus('#cart-status', error.message, true); }
});

$('#cart-list').addEventListener('change', async (event) => {
  const input = event.target.closest('[data-cart-quantity]');
  if (!input) return;
  setStatus('#cart-status', t('loading'));
  try {
    await api(`/api/cart/items/${encodeURIComponent(input.dataset.cartQuantity)}`, { method: 'PATCH', body: JSON.stringify({ quantity: Number(input.value) }) });
    setStatus('#cart-status', t('success')); await loadCart($('#cart-store-select').value);
  } catch (error) { setStatus('#cart-status', error.message, true); }
});

$('#cart-list').addEventListener('click', async (event) => {
  const button = event.target.closest('[data-cart-remove]');
  if (!button) return;
  setStatus('#cart-status', t('loading'));
  try {
    await api(`/api/cart/items/${encodeURIComponent(button.dataset.cartRemove)}`, { method: 'DELETE' });
    setStatus('#cart-status', t('success')); await loadCart($('#cart-store-select').value);
  } catch (error) { setStatus('#cart-status', error.message, true); }
});
