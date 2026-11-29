const STORE_LIST_HASH = '#/workspace/stores';
const STORE_SECTIONS_HASH = '#/workspace/overview';

const isStoreList = () => window.location.hash === STORE_LIST_HASH || window.location.hash.startsWith(`${STORE_LIST_HASH}?`);

const installStoreNavigation = () => {
  document.addEventListener('click', event => {
    const target = (event.target as Element | null)?.closest?.('button');
    if (!target || !isStoreList()) return;

    const label = (target.textContent || '').replace(/\s+/g, ' ').trim();
    const opensSections = [
      'المتجر النشط حالياً',
      'التبديل لإدارة هذا المتجر',
      'Active Store',
      'Switch to This Store'
    ].some(value => label.includes(value));

    if (!opensSections) return;

    window.setTimeout(() => {
      if (!isStoreList()) return;
      window.history.pushState({ qabsWorkspace: 'overview' }, '', STORE_SECTIONS_HASH);
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    }, 0);
  });
};

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', installStoreNavigation, { once: true });
} else {
  installStoreNavigation();
}
