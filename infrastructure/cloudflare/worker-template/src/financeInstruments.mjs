const FINANCE_PERMISSION_KEYS = ['finance.read', 'finance.manage'];
const ALLOWED_TYPES = new Set(['bank_account', 'visa_card', 'crypto_wallet']);
const CURRENCY_RE = /^[A-Z]{3}$/;
const ADDRESS_RE = /^[A-Za-z0-9:_\-\.]{8,160}$/;

export function validateFinancialInstrumentInput(data, type, { partial = false } = {}) {
  if (!ALLOWED_TYPES.has(type) || !data || typeof data !== 'object' || Array.isArray(data)) return { ok: false, error: 'invalid_financial_instrument' };
  if (type === 'bank_account') {
    const provider = typeof data.provider === 'string' ? data.provider.trim() : '';
    const institutionName = typeof data.institution_name === 'string' ? data.institution_name.trim() : '';
    const accountName = typeof data.account_name === 'string' ? data.account_name.trim() : '';
    const accountType = data.account_type;
    const currency = typeof data.currency === 'string' ? data.currency.trim().toUpperCase() : '';
    const maskedAccount = typeof data.masked_account === 'string' ? data.masked_account.trim() : '';
    if (!provider || !institutionName || !accountName || !['checking', 'savings', 'business', 'other'].includes(accountType) || !CURRENCY_RE.test(currency) || !/^[*Xx•·#0-9 -]{4,34}$/.test(maskedAccount) || (!/[*Xx•·#]/.test(maskedAccount) && maskedAccount.replaceAll(/\D/g, '').length > 4)) return { ok: false, error: 'invalid_bank_account' };
    return { ok: true, values: { provider, institutionName, accountName, accountType, currency, maskedAccount, externalReference: typeof data.external_reference === 'string' ? data.external_reference.trim().slice(0, 180) : null } };
  }
  if (type === 'visa_card') {
    const provider = typeof data.provider === 'string' ? data.provider.trim() : '';
    const last4 = typeof data.last4 === 'string' ? data.last4.trim() : '';
    const expMonth = Number(data.exp_month), expYear = Number(data.exp_year);
    if (!provider || !/^\d{4}$/.test(last4) || !Number.isInteger(expMonth) || expMonth < 1 || expMonth > 12 || !Number.isInteger(expYear) || expYear < new Date().getUTCFullYear() || expYear > 2200 || typeof data.external_payment_method_id !== 'string' || !data.external_payment_method_id.trim()) return { ok: false, error: 'invalid_visa_card' };
    return { ok: true, values: { provider, last4, expMonth, expYear, externalPaymentMethodId: data.external_payment_method_id.trim().slice(0, 180) } };
  }
  const assetSymbol = typeof data.asset_symbol === 'string' ? data.asset_symbol.trim().toUpperCase() : '';
  const network = typeof data.network === 'string' ? data.network.trim() : '';
  const address = typeof data.address === 'string' ? data.address.trim() : '';
  if (!/^[A-Z0-9]{2,16}$/.test(assetSymbol) || !/^[A-Za-z0-9 _.-]{2,40}$/.test(network) || !ADDRESS_RE.test(address) || /^(0x)?[a-f0-9]{64}$/i.test(address)) return { ok: false, error: 'invalid_crypto_wallet' };
  return { ok: true, values: { assetSymbol, network, address, label: typeof data.label === 'string' ? data.label.trim().slice(0, 120) : null, custodyProvider: typeof data.custody_provider === 'string' ? data.custody_provider.trim().slice(0, 120) : null } };
}

export function createFinancialInstrumentHandler({ json, readJson, mutationSession, currentSession }) {
  async function access(request, env, storeId, mutate) {
    const auth = mutate ? await mutationSession(request, env) : { row: await currentSession(request, env) };
    if (auth.error) return auth;
    if (!auth.row) return { error: json({ error: 'authentication_required' }, 401) };
    const store = await env.DB.prepare(`SELECT id,owner_user_id,name FROM stores WHERE id=? AND (owner_user_id=? OR EXISTS (SELECT 1 FROM store_member_permissions sm WHERE sm.store_id=stores.id AND sm.user_id=? AND sm.permission_key=?))`).bind(storeId, auth.row.id, auth.row.id, mutate ? 'finance.manage' : 'finance.read').first();
    if (!store && ['owner', 'admin'].includes(auth.row.role)) {
      const adminStore = await env.DB.prepare('SELECT id,owner_user_id,name FROM stores WHERE id=?').bind(storeId).first();
      if (adminStore) return { row: auth.row, store: adminStore };
    }
    if (!store) return { error: json({ error: 'store_not_found' }, 404) };
    return { row: auth.row, store };
  }
  return async function handle(request, env, storeId, instrumentType = null, instrumentId = null) {
    const mutate = request.method !== 'GET';
    const auth = await access(request, env, storeId, mutate);
    if (auth.error) return auth.error;
    if (request.method === 'GET') {
      const [banks, cards, wallets] = await Promise.all([
        env.DB.prepare('SELECT id,store_id,provider,institution_name,account_name,account_type,currency,masked_account,external_reference,status,created_at,updated_at FROM bank_accounts WHERE store_id=? ORDER BY created_at DESC').bind(storeId).all(),
        env.DB.prepare('SELECT id,store_id,provider,brand,last4,exp_month,exp_year,status,created_at,updated_at FROM payment_cards WHERE store_id=? ORDER BY created_at DESC').bind(storeId).all(),
        env.DB.prepare('SELECT id,store_id,asset_symbol,network,address,label,custody_provider,status,created_at,updated_at FROM crypto_wallets WHERE store_id=? ORDER BY created_at DESC').bind(storeId).all()
      ]);
      return json({ bankAccounts: banks.results || [], visaCards: cards.results || [], cryptoWallets: wallets.results || [] });
    }
    if (request.method === 'POST' && instrumentType) {
      const valid = validateFinancialInstrumentInput(await readJson(request), instrumentType);
      if (!valid.ok) return json({ error: valid.error }, 400);
      const id = crypto.randomUUID(), now = new Date().toISOString();
      try {
        if (instrumentType === 'bank_account') {
          const v = valid.values;
          await env.DB.prepare('INSERT INTO bank_accounts(id,store_id,owner_user_id,provider,institution_name,account_name,account_type,currency,masked_account,external_reference,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,\'pending\',?,?)').bind(id, storeId, auth.row.id, v.provider, v.institutionName, v.accountName, v.accountType, v.currency, v.maskedAccount, v.externalReference, now, now).run();
        } else if (instrumentType === 'visa_card') {
          const v = valid.values;
          await env.DB.prepare('INSERT INTO payment_cards(id,store_id,owner_user_id,provider,brand,last4,exp_month,exp_year,external_payment_method_id,status,created_at,updated_at) VALUES(?,?,?,?,\'visa\',?,?,?,? ,\'pending\',?,?)').bind(id, storeId, auth.row.id, v.provider, v.last4, v.expMonth, v.expYear, v.externalPaymentMethodId, now, now).run();
        } else {
          const v = valid.values;
          await env.DB.prepare('INSERT INTO crypto_wallets(id,store_id,owner_user_id,asset_symbol,network,address,label,custody_provider,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,? ,\'pending\',?,?)').bind(id, storeId, auth.row.id, v.assetSymbol, v.network, v.address, v.label, v.custodyProvider, now, now).run();
        }
      } catch (error) {
        if (/unique|constraint/i.test(String(error?.message || error))) return json({ error: 'financial_instrument_exists' }, 409);
        throw error;
      }
      await env.DB.prepare("INSERT INTO audit_events(id,actor_user_id,action,resource_type,resource_id,outcome,metadata_json) VALUES(?,?,'finance.instrument.add','financial_instrument',?,'success',?)").bind(crypto.randomUUID(), auth.row.id, id, JSON.stringify({ storeId, type: instrumentType })).run();
      return json({ id, type: instrumentType, status: 'pending' }, 201);
    }
    if (request.method === 'DELETE' && instrumentType && instrumentId) {
      const table = instrumentType === 'bank_account' ? 'bank_accounts' : instrumentType === 'visa_card' ? 'payment_cards' : instrumentType === 'crypto_wallet' ? 'crypto_wallets' : null;
      if (!table) return json({ error: 'invalid_financial_instrument' }, 400);
      await env.DB.prepare(`UPDATE ${table} SET status='disabled',updated_at=? WHERE id=? AND store_id=?`).bind(new Date().toISOString(), instrumentId, storeId).run();
      return json({ disabled: true });
    }
    return json({ error: 'method_not_allowed' }, 405, { Allow: 'GET, POST, DELETE' });
  };
}
