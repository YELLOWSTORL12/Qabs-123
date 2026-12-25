import React, { useEffect, useState } from 'react';
import { CreditCard, Landmark, RefreshCw, ShieldCheck, Trash2, Wallet } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { createStudioApi } from '../services/studioApi.mjs';

const api = createStudioApi();
type Store = { id: string; name: string };
type Bank = { id: string; institution_name: string; account_name: string; account_type: string; currency: string; masked_account: string; status: string; };
type Card = { id: string; provider: string; brand: string; last4: string; exp_month: number; exp_year: number; status: string; };
type CryptoWallet = { id: string; asset_symbol: string; network: string; address: string; label?: string | null; status: string; };

export const FinancialAccountsView: React.FC = () => {
  const { language, activeStoreId, setActiveStoreId, user } = useApp();
  const isAr = language === 'ar';
  const [stores, setStores] = useState<Store[]>([]), [storeId, setStoreId] = useState(activeStoreId || '');
  const [banks, setBanks] = useState<Bank[]>([]), [cards, setCards] = useState<Card[]>([]), [wallets, setWallets] = useState<CryptoWallet[]>([]);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [bank, setBank] = useState({ provider: '', institution_name: '', account_name: '', account_type: 'business', currency: 'SAR', masked_account: '', external_reference: '' });
  const [card, setCard] = useState({ provider: '', last4: '', exp_month: '', exp_year: '', external_payment_method_id: '' });
  const [wallet, setWallet] = useState({ asset_symbol: 'BTC', network: '', address: '', label: '', custody_provider: '' });

  const load = async (id = storeId) => {
    if (!id) return;
    setError('');
    try {
      const result = await api.listFinancialInstruments(id);
      setBanks(Array.isArray(result?.bankAccounts) ? result.bankAccounts : []);
      setCards(Array.isArray(result?.visaCards) ? result.visaCards : []);
      setWallets(Array.isArray(result?.cryptoWallets) ? result.cryptoWallets : []);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'finance_load_failed'); }
  };
  useEffect(() => {
    if (!user.id || user.id === 'guest') return;
    api.listStoreDrafts().then(result => {
      const rows = Array.isArray(result?.stores) ? result.stores as Store[] : [];
      setStores(rows);
      const next = rows.some(row => row.id === activeStoreId) ? activeStoreId : rows[0]?.id || '';
      setStoreId(next);
      if (next && next !== activeStoreId) setActiveStoreId(next);
    }).catch(() => setError('store_list_failed'));
  }, [user.id]);
  useEffect(() => { if (storeId) load(storeId); }, [storeId]);
  const chooseStore = (id: string) => { setStoreId(id); setActiveStoreId(id); };
  const submit = async (action: () => Promise<unknown>) => { setBusy(true); setError(''); try { await action(); await load(); } catch (cause) { setError(cause instanceof Error ? cause.message : 'finance_save_failed'); } finally { setBusy(false); } };
  const disable = (type: 'bank_account' | 'visa_card' | 'crypto_wallet', id: string) => submit(() => api.disableFinancialInstrument(storeId, type, id));
  const field = (value: string, onChange: (value: string) => void, placeholder: string, type = 'text') => <input type={type} value={value} onChange={event => onChange(event.target.value)} placeholder={placeholder} className="min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs" />;

  return <div dir={isAr ? 'rtl' : 'ltr'} className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><div className="text-xs font-bold text-[#A07D32]">{isAr ? 'بيانات مالية مرمّزة ومحفوظة في قاعدة المتجر' : 'Tokenized financial data saved in the store database'}</div><h2 className="text-2xl font-black text-[#004457] dark:text-white">{isAr ? 'الحسابات والبطاقات والعملات الرقمية' : 'Accounts, cards & crypto'}</h2></div><div className="flex gap-2"><select value={storeId} onChange={event => chooseStore(event.target.value)} className="rounded-xl border px-3 py-2 text-xs font-bold">{stores.map(store => <option key={store.id} value={store.id}>{store.name}</option>)}</select><button onClick={() => load()} disabled={busy} className="rounded-xl border p-2" aria-label={isAr ? 'تحديث' : 'Refresh'}><RefreshCw size={16} /></button></div></div>
    <div className="flex items-start gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-950"><ShieldCheck size={17} className="mt-0.5 shrink-0" /><span>{isAr ? 'الحماية مفعّلة: لا تُحفظ أرقام البطاقات الكاملة أو CVV أو بيانات الدخول البنكية أو المفاتيح الخاصة. بطاقة Visa تحتاج مرجعاً مرمّزاً من مزوّد الدفع.' : 'Secure by design: full card numbers, CVV, bank credentials and private keys are never stored. Visa cards require a provider token.'}</span></div>
    {error && <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">{error}</div>}
    <section className="rounded-2xl border border-slate-200 bg-white p-4"><h3 className="mb-3 flex items-center gap-2 font-black text-[#004457]"><Landmark size={18} />{isAr ? 'حساب بنكي' : 'Bank account'}</h3><form onSubmit={event => { event.preventDefault(); submit(() => api.addBankAccount(storeId, bank)); }} className="grid grid-cols-1 gap-2 md:grid-cols-4">{field(bank.provider, value => setBank({ ...bank, provider: value }), isAr ? 'المزوّد' : 'Provider')}{field(bank.institution_name, value => setBank({ ...bank, institution_name: value }), isAr ? 'اسم البنك' : 'Institution')}{field(bank.account_name, value => setBank({ ...bank, account_name: value }), isAr ? 'اسم الحساب' : 'Account name')}<select value={bank.account_type} onChange={event => setBank({ ...bank, account_type: event.target.value })} className="rounded-xl border border-slate-200 px-3 py-2 text-xs"><option value="business">{isAr ? 'تجاري' : 'Business'}</option><option value="checking">{isAr ? 'جارٍ' : 'Checking'}</option><option value="savings">{isAr ? 'توفير' : 'Savings'}</option></select>{field(bank.currency, value => setBank({ ...bank, currency: value.toUpperCase() }), 'SAR / USD')}{field(bank.masked_account, value => setBank({ ...bank, masked_account: value }), isAr ? 'آخر أرقام الحساب مثل ****1234' : 'Masked account e.g. ****1234')}{field(bank.external_reference, value => setBank({ ...bank, external_reference: value }), isAr ? 'مرجع المزوّد (اختياري)' : 'Provider reference (optional)')}<button disabled={busy || !storeId} className="rounded-xl bg-[#004457] px-4 py-2 text-xs font-bold text-white">{isAr ? 'إضافة للحساب' : 'Add account'}</button></form><div className="mt-3 space-y-2">{banks.map(item => <InstrumentRow key={item.id} title={`${item.institution_name} · ${item.masked_account}`} subtitle={`${item.account_name} · ${item.currency}`} status={item.status} onDisable={() => disable('bank_account', item.id)} isAr={isAr} />)}</div></section>
    <section className="rounded-2xl border border-slate-200 bg-white p-4"><h3 className="mb-3 flex items-center gap-2 font-black text-[#004457]"><CreditCard size={18} />{isAr ? 'بطاقة Visa' : 'Visa card'}</h3><p className="mb-3 text-[11px] text-slate-500">{isAr ? 'استخدم رمزاً من Stripe أو مزوّد الدفع؛ لا تدخل رقم البطاقة أو CVV هنا.' : 'Use a Stripe/provider token; never enter a PAN or CVV here.'}</p><form onSubmit={event => { event.preventDefault(); submit(() => api.addVisaCard(storeId, { ...card, exp_month: Number(card.exp_month), exp_year: Number(card.exp_year) })); }} className="grid grid-cols-1 gap-2 md:grid-cols-5">{field(card.provider, value => setCard({ ...card, provider: value }), isAr ? 'المزوّد' : 'Provider')}{field(card.last4, value => setCard({ ...card, last4: value }), isAr ? 'آخر 4 أرقام' : 'Last 4')}{field(card.exp_month, value => setCard({ ...card, exp_month: value }), 'MM', 'number')}{field(card.exp_year, value => setCard({ ...card, exp_year: value }), 'YYYY', 'number')}{field(card.external_payment_method_id, value => setCard({ ...card, external_payment_method_id: value }), isAr ? 'مرجع الدفع المرمّز' : 'Provider token')}<button disabled={busy || !storeId} className="rounded-xl bg-[#004457] px-4 py-2 text-xs font-bold text-white md:col-span-5">{isAr ? 'إضافة بطاقة مرمّزة' : 'Add tokenized card'}</button></form><div className="mt-3 space-y-2">{cards.map(item => <InstrumentRow key={item.id} title={`Visa •••• ${item.last4}`} subtitle={`${item.exp_month}/${item.exp_year}`} status={item.status} onDisable={() => disable('visa_card', item.id)} isAr={isAr} />)}</div></section>
    <section className="rounded-2xl border border-slate-200 bg-white p-4"><h3 className="mb-3 flex items-center gap-2 font-black text-[#004457]"><Wallet size={18} />{isAr ? 'محفظة عملة رقمية' : 'Crypto wallet'}</h3><form onSubmit={event => { event.preventDefault(); submit(() => api.addCryptoWallet(storeId, { ...wallet })); }} className="grid grid-cols-1 gap-2 md:grid-cols-4">{field(wallet.asset_symbol, value => setWallet({ ...wallet, asset_symbol: value.toUpperCase() }), 'BTC / USDT')}{field(wallet.network, value => setWallet({ ...wallet, network: value }), isAr ? 'الشبكة' : 'Network')}{field(wallet.address, value => setWallet({ ...wallet, address: value }), isAr ? 'العنوان العام فقط' : 'Public address only')}{field(wallet.label, value => setWallet({ ...wallet, label: value }), isAr ? 'الوصف' : 'Label')}{field(wallet.custody_provider, value => setWallet({ ...wallet, custody_provider: value }), isAr ? 'حافظ الأصول (اختياري)' : 'Custody provider (optional)')}<button disabled={busy || !storeId} className="rounded-xl bg-[#004457] px-4 py-2 text-xs font-bold text-white">{isAr ? 'إضافة محفظة' : 'Add wallet'}</button></form><div className="mt-3 space-y-2">{wallets.map(item => <InstrumentRow key={item.id} title={`${item.asset_symbol} · ${item.network}`} subtitle={item.address} status={item.status} onDisable={() => disable('crypto_wallet', item.id)} isAr={isAr} />)}</div></section>
  </div>;
};
const InstrumentRow: React.FC<{ title: string; subtitle: string; status: string; onDisable: () => void; isAr: boolean }> = ({ title, subtitle, status, onDisable, isAr }) => <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50 p-3"><div><div className="text-sm font-black text-[#004457]">{title}</div><div className="max-w-[38rem] truncate text-[11px] text-slate-500">{subtitle}</div></div><div className="flex items-center gap-2"><span className="rounded-full bg-amber-100 px-2 py-1 text-[10px] font-bold">{status}</span><button onClick={onDisable} className="rounded-lg bg-rose-50 p-2 text-rose-700" aria-label={isAr ? 'تعطيل' : 'Disable'}><Trash2 size={14} /></button></div></div>;
